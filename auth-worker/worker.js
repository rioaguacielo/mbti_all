// MBTI 광장 · 모두의 생일 카카오·네이버 로그인 중계 서버 (Cloudflare Workers)
// 하는 일: 카카오/네이버 로그인 → 회원 번호 확인 → Firebase 로그인용 1시간짜리 토큰을 만들어 광장으로 돌려보냄
//
// Cloudflare 대시보드 › Workers › 설정 › 변수 및 비밀(Secrets)에 넣을 값:
//   FIREBASE_CLIENT_EMAIL   서비스 계정 키 JSON의 client_email
//   FIREBASE_PRIVATE_KEY    서비스 계정 키 JSON의 private_key (-----BEGIN PRIVATE KEY----- 포함 전체)
//   KAKAO_REST_KEY          카카오 앱의 REST API 키
//   KAKAO_CLIENT_SECRET     (선택) 카카오 Client Secret을 켰다면 그 값
//   NAVER_CLIENT_ID         네이버 앱의 Client ID
//   NAVER_CLIENT_SECRET     네이버 앱의 Client Secret
//   RETURN_URL              https://omnicanvas.kr/mbti_all/square.html
//   RETURN_URL_MODU         https://omnicanvas.kr/modu-birthday/   (모두의 생일, state가 modu_ 로 시작할 때)
//   FIREBASE_PROJECT_ID     mbti-all  (토스 연결 끊기 때 데이터 삭제용, wrangler.toml vars)
//   TOSS_UNLINK_BASIC       토스 콘솔 '연결 끊기 콜백'에 넣은 Basic 인증 값 (아이디:비밀번호)
//
// 바인딩: TOSS_MTLS = 앱인토스 콘솔에서 받은 mTLS 인증서 (wrangler.toml)

const AUD = "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit";

import { nextEvent, kindInfo, formatSolarDate } from "./bd/lib/birthday.js";
import { stepsFor, DEFAULT as NOTIFY_DEFAULT } from "./bd/lib/notify.js";

export default {
  // 매일 오전(한국 시각) 모두의 생일 단계별 알림
  async scheduled(event, env, ctx) {
    ctx.waitUntil(sendBirthdayReminders(env).catch((e) => console.error("reminder", e && e.stack || e)));
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    const self = url.origin;
    try {
      switch (url.pathname) {
        case "/kakao/start": return start("kakao", url, env, self);
        case "/naver/start": return start("naver", url, env, self);
        case "/kakao/callback": return callback("kakao", url, env, self);
        case "/naver/callback": return callback("naver", url, env, self);
        case "/toss/login": return await tossLogin(req, env);
        case "/toss/unlink": return await tossUnlink(req, url, env, "modu-mbti");
        case "/toss/unlink/modu-birthday": return await tossUnlink(req, url, env, "modu-birthday");
        case "/bd/remind-run": return await remindRun(req, env);
        case "/admin/stats": return await adminStats(req, env);
        default: return new Response("MBTI 광장 로그인 서버", { status: 200 });
      }
    } catch (e) {
      if (url.pathname.startsWith("/toss/")) return json({ error: "server_error" }, 500);
      return back(env, { error: "login_failed" });
    }
  }
};

/* ---------- 토스 로그인 (앱인토스 미니앱) ---------- */
const TOSS_API = "https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/user/oauth2";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };

function json(o, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", ...CORS } });
}

// 토스 미니앱별 설정: 인증서(mTLS 바인딩), 계정 앞글자, 연결 끊기 비밀값, 지울 데이터
const TOSS_APPS = {
  "modu-mbti": { mtls: "TOSS_MTLS", prefix: "toss_", unlink: "TOSS_UNLINK_BASIC", cleanup: (env, uid) => deleteUserData(env, uid) },
  "modu-birthday": { mtls: "TOSS_MTLS_BD", prefix: "tossbd_", unlink: "TOSS_UNLINK_BASIC_BD", cleanup: (env, uid) => deleteBirthdayData(env, uid) }
};

function tossFetch(env, path, init, app = "modu-mbti") {
  // 앱인토스 서버는 mTLS 인증서로만 호출할 수 있어요
  const binding = env[TOSS_APPS[app].mtls];
  if (!binding) throw new Error("no_mtls_binding");
  return binding.fetch(path.startsWith("https://") ? path : TOSS_API + path, init);
}

async function tossLogin(req, env) {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const { authorizationCode, referrer, app: appIn } = await req.json().catch(() => ({}));
  if (typeof authorizationCode !== "string" || !authorizationCode) return json({ error: "bad_request" }, 400);
  const app = TOSS_APPS[appIn] ? appIn : "modu-mbti";

  const t = await (await tossFetch(env, "/generate-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ authorizationCode, referrer: referrer || "DEFAULT" })
  }, app)).json().catch(() => ({}));
  const accessToken = t && t.success && t.success.accessToken;
  if (!accessToken) return json({ error: "token" }, 401);

  const me = await (await tossFetch(env, "/login-me", {
    headers: { Authorization: "Bearer " + accessToken }
  }, app)).json().catch(() => ({}));
  const userKey = me && me.success && me.success.userKey;
  if (userKey == null) return json({ error: "profile" }, 401);

  // 개인정보(이름·전화번호 등)는 쓰지 않고 userKey만으로 광장 계정을 만들어요
  // 앱마다 계정을 따로 만들어요 (모두의 MBTI: toss_…, 모두의 생일: tossbd_…)
  const token = await customToken(env, TOSS_APPS[app].prefix + userKey);
  return json({ token });
}

async function tossUnlink(req, url, env, app) {
  // 사용자가 토스에서 연결을 끊으면 그 앱에 남은 그 사람 데이터를 지워요
  // 토스는 콘솔에 넣은 Basic Auth 값을 base64로 바꿔 보내요 ("Basic xxx" 또는 "xxx")
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const A = TOSS_APPS[app];
  const secret = env[A.unlink];
  if (!secret) return json({ error: "unauthorized" }, 401);
  const got = (req.headers.get("Authorization") || "").replace(/^Basic\s+/i, "").trim();
  let decoded = "";
  try { decoded = atob(got); } catch (e) {}
  if (decoded !== secret && got !== secret) return json({ error: "unauthorized" }, 401);
  let body = {};
  if (req.method === "POST") {
    const t = await req.text().catch(() => "");
    try { body = JSON.parse(t); } catch (e) { body = Object.fromEntries(new URLSearchParams(t)); }
  }
  const pick = (k) => (body && body[k] != null ? body[k] : url.searchParams.get(k));
  const userKey = pick("userKey") ?? pick("user_key");
  if (userKey == null || !/^\d+$/.test(String(userKey))) return json({ error: "bad_request" }, 400);
  // 콘솔 '테스트하기'는 userKey=0으로 불러요: 지울 것이 없어도 정상으로 답해요
  await A.cleanup(env, A.prefix + userKey);
  return json({ ok: true, referrer: pick("referrer") || null });
}

/* Firestore 데이터 지우기 (서비스 계정으로 REST 호출) */
async function googleToken(env, scope = "https://www.googleapis.com/auth/datastore") {
  const now = Math.floor(Date.now() / 1000);
  const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({
    iss: env.FIREBASE_CLIENT_EMAIL, scope,
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600
  })}`;
  const key = await importKey(env.FIREBASE_PRIVATE_KEY);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const r = await (await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(new Uint8Array(sig))}` })
  })).json();
  return r.access_token;
}

async function deleteUserData(env, uid) {
  const tok = await googleToken(env);
  const root = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const H = { Authorization: "Bearer " + tok, "Content-Type": "application/json" };
  const del = (name) => fetch("https://firestore.googleapis.com/v1/" + name, { method: "DELETE", headers: H });
  const list = async (path) => {
    const r = await (await fetch(`${root}/${path}?pageSize=300`, { headers: H })).json();
    return (r.documents || []).map((d) => d.name);
  };
  const query = async (parent, collectionId, allDescendants) => {
    const r = await (await fetch(`${parent}:runQuery`, {
      method: "POST", headers: H,
      body: JSON.stringify({ structuredQuery: {
        from: [{ collectionId, allDescendants: !!allDescendants }],
        where: { fieldFilter: { field: { fieldPath: "uid" }, op: "EQUAL", value: { stringValue: uid } } },
        limit: 500
      } })
    })).json();
    return (Array.isArray(r) ? r : []).filter((x) => x.document).map((x) => x.document.name);
  };

  // 내 프로필·결과·차단 목록
  for (const sub of ["results", "blocks"]) for (const n of await list(`users/${uid}/${sub}`)) await del(n);
  await del(`projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${uid}`);
  // 내가 쓴 글(글에 달린 댓글·공감·신고까지)
  for (const n of await query(root, "posts")) {
    const rel = n.split("/documents/")[1];
    for (const sub of ["comments", "likes", "reports"]) for (const c of await list(`${rel}/${sub}`)) await del(c);
    await del(n);
  }
  // 다른 글에 단 내 댓글·공감·신고
  for (const g of ["comments", "likes", "reports"]) for (const n of await query(root, g, true)) await del(n);
}

/* 모두의 생일 데이터 지우기: 백업한 날짜 목록, 라운지 프로필·글·댓글·공감·신고, 미니홈 */
async function deleteBirthdayData(env, uid) {
  const tok = await googleToken(env);
  const P = env.FIREBASE_PROJECT_ID;
  const root = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;
  const H = { Authorization: "Bearer " + tok, "Content-Type": "application/json" };
  const del = (name) => fetch("https://firestore.googleapis.com/v1/" + name, { method: "DELETE", headers: H });
  const docName = (path) => `projects/${P}/databases/(default)/documents/${path}`;
  const list = async (path) => {
    const r = await (await fetch(`${root}/${path}?pageSize=300`, { headers: H })).json();
    return (r.documents || []).map((d) => d.name);
  };
  const byUid = async (collectionId) => {
    const r = await (await fetch(`${root}:runQuery`, {
      method: "POST", headers: H,
      body: JSON.stringify({ structuredQuery: {
        from: [{ collectionId, allDescendants: true }],
        where: { fieldFilter: { field: { fieldPath: "uid" }, op: "EQUAL", value: { stringValue: uid } } },
        limit: 500
      } })
    })).json();
    return (Array.isArray(r) ? r : []).filter((x) => x.document).map((x) => x.document.name);
  };

  // 백업한 내 생일·날짜 목록
  await del(docName(`bd_private/${uid}`));
  // 라운지 프로필과 차단 목록
  for (const n of await list(`bd_users/${uid}/blocks`)) await del(n);
  await del(docName(`bd_users/${uid}`));
  // 미니홈(위시리스트·방명록·찜까지)
  for (const sub of ["wishes", "guestbook", "claims"]) for (const n of await list(`bd_homes/${uid}/${sub}`)) await del(n);
  await del(docName(`bd_homes/${uid}`));
  // 라운지에 쓴 글(글에 달린 댓글·공감·신고까지)
  for (const n of (await byUid("posts")).filter((x) => x.includes("/bd_rooms/"))) {
    const rel = n.split("/documents/")[1];
    for (const sub of ["comments", "likes", "reports"]) for (const c of await list(`${rel}/${sub}`)) await del(c);
    await del(n);
  }
  // 다른 사람 글·미니홈에 남긴 댓글·공감·신고·방명록·찜
  for (const g of ["comments", "likes", "reports", "guestbook", "claims"])
    for (const n of (await byUid(g)).filter((x) => x.includes("/bd_"))) await del(n);
}

function cleanState(s) {
  return /^[A-Za-z0-9_-]{16,64}$/.test(s || "") ? s : null;
}

function start(provider, url, env, self) {
  const state = cleanState(url.searchParams.get("state"));
  if (!state) return new Response("bad state", { status: 400 });
  const redirect = `${self}/${provider}/callback`;
  let to;
  if (provider === "kakao") {
    to = new URL("https://kauth.kakao.com/oauth/authorize");
    to.searchParams.set("client_id", env.KAKAO_REST_KEY);
  } else {
    to = new URL("https://nid.naver.com/oauth2.0/authorize");
    to.searchParams.set("client_id", env.NAVER_CLIENT_ID);
  }
  to.searchParams.set("response_type", "code");
  to.searchParams.set("redirect_uri", redirect);
  to.searchParams.set("state", state);
  return Response.redirect(to.toString(), 302);
}

async function callback(provider, url, env, self) {
  const state = cleanState(url.searchParams.get("state"));
  const code = url.searchParams.get("code");
  if (!state || !code) return back(env, { error: "cancelled", state: state || "" });
  const redirect = `${self}/${provider}/callback`;
  let id;

  if (provider === "kakao") {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: env.KAKAO_REST_KEY,
      redirect_uri: redirect,
      code
    });
    if (env.KAKAO_CLIENT_SECRET) body.set("client_secret", env.KAKAO_CLIENT_SECRET);
    const t = await (await fetch("https://kauth.kakao.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
      body
    })).json();
    if (!t.access_token) return back(env, { error: "token", state });
    const me = await (await fetch("https://kapi.kakao.com/v2/user/me", {
      headers: { Authorization: "Bearer " + t.access_token }
    })).json();
    id = me && me.id;
  } else {
    const q = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: env.NAVER_CLIENT_ID,
      client_secret: env.NAVER_CLIENT_SECRET,
      code,
      state
    });
    const t = await (await fetch("https://nid.naver.com/oauth2.0/token?" + q)).json();
    if (!t.access_token) return back(env, { error: "token", state });
    const me = await (await fetch("https://openapi.naver.com/v1/nid/me", {
      headers: { Authorization: "Bearer " + t.access_token }
    })).json();
    id = me && me.response && me.response.id;
  }
  if (!id) return back(env, { error: "profile", state });

  const token = await customToken(env, `${provider}_${id}`.slice(0, 128));
  return back(env, { ct: token, state });
}

function back(env, params) {
  const modu = (params.state || "").startsWith("modu_") && env.RETURN_URL_MODU;
  const u = new URL(modu ? env.RETURN_URL_MODU : env.RETURN_URL);
  u.hash = new URLSearchParams(params).toString();
  return Response.redirect(u.toString(), 302);
}

// Firebase 커스텀 토큰(JWT, RS256) 만들기
async function customToken(env, uid) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iss: env.FIREBASE_CLIENT_EMAIL,
    sub: env.FIREBASE_CLIENT_EMAIL,
    aud: AUD,
    iat: now,
    exp: now + 3600,
    uid
  };
  const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc(header)}.${enc(payload)}`;
  const key = await importKey(env.FIREBASE_PRIVATE_KEY);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${b64url(new Uint8Array(sig))}`;
}

async function importKey(pem) {
  const clean = pem.replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

function b64url(bytes) {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/* ---------- 모두의 생일 단계별 알림 (토스 스마트발송) ---------- */
const SEND_URL = "https://apps-in-toss-api.toss.im/api-partner/v1/apps-in-toss/messenger/send-message";

// Firestore REST 값 → 일반 값
function fsVal(v) {
  if (!v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fsVal);
  if ("mapValue" in v) return fsMap(v.mapValue.fields || {});
  return null;
}
const fsMap = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fsVal(v)]));

/** 한국 날짜의 '오늘'(로컬 Date 0시) */
function kstToday(now = Date.now()) {
  const d = new Date(now + 9 * 3600 * 1000);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

const WHEN = (n) => (n === 0 ? "오늘" : n === 1 ? "내일" : n === 7 ? "일주일 뒤" : n === 30 ? "한 달 뒤" : `${n}일 뒤`);

/** 한 사람의 오늘 보낼 알림 목록 (순수 함수, 테스트용으로 내보냄) */
export function remindersFor(data, today) {
  const s = { ...NOTIFY_DEFAULT, ...(data.notify || {}) };
  if (!s.on) return [];
  const out = [];
  for (const b of data.birthdays || []) {
    const steps = stepsFor(b, s);
    if (!steps.length) continue;
    const ev = nextEvent(b, today);
    if (!ev || !steps.includes(ev.daysLeft)) continue;
    const k = kindInfo(b);
    const what = ev.label && ev.label !== k.short ? `${b.name} ${ev.label}` : `${b.name}${k.short === "생일" ? " 생일" : ""}`;
    out.push({
      id: b.id,
      context: {
        name: what.trim(),
        when: WHEN(ev.daysLeft),
        dday: ev.daysLeft === 0 ? "D-DAY" : `D-${ev.daysLeft}`,
        date: formatSolarDate(ev.date)
      }
    });
  }
  return out.slice(0, 5);
}

async function sendBirthdayReminders(env, opts = {}) {
  const code = env.BD_NOTIFY_TEMPLATE;
  if (!code) return { skipped: "no_template" };
  const tok = await googleToken(env);
  const P = env.FIREBASE_PROJECT_ID;
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents:runQuery`, {
    method: "POST",
    headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: "bd_private" }],
      where: { fieldFilter: { field: { fieldPath: "notify.on" }, op: "EQUAL", value: { booleanValue: true } } }
    } })
  });
  const rows = (await r.json()) || [];
  const today = kstToday();
  let users = 0, sent = 0, failed = 0;
  for (const row of rows) {
    if (!row.document) continue;
    const uid = row.document.name.split("/").pop();
    if (!uid.startsWith("tossbd_")) continue;
    if (opts.only && uid !== opts.only) continue;
    const userKey = uid.slice("tossbd_".length);
    const list = remindersFor(fsMap(row.document.fields || {}), today);
    if (!list.length) continue;
    users++;
    for (const m of list) {
      if (opts.dry) { sent++; continue; }
      try {
        const res = await tossFetch(env, SEND_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-toss-user-key": userKey },
          body: JSON.stringify({ templateSetCode: code, context: m.context })
        }, "modu-birthday");
        const j = await res.json().catch(() => ({}));
        if (res.ok && j.resultType === "SUCCESS") sent++; else { failed++; console.log("send fail", res.status, JSON.stringify(j).slice(0, 300)); }
      } catch (e) { failed++; console.log("send error", e && e.message); }
    }
  }
  return { users, sent, failed, total: rows.length };
}

// 수동 실행·점검용 (관리 비밀값이 있어야 함). ?dry=1 이면 보내지 않고 셈만 한다
async function remindRun(req, env) {
  const url = new URL(req.url);
  if (!env.BD_ADMIN_KEY || req.headers.get("x-admin-key") !== env.BD_ADMIN_KEY) return json({ error: "unauthorized" }, 401);
  return json(await sendBirthdayReminders(env, { dry: url.searchParams.get("dry") === "1", only: url.searchParams.get("uid") || undefined }));
}

/* ---------- 관리자 통계 (MBTI·모두의 생일) ---------- */
const STATS_ORIGINS = ["https://omnicanvas.kr", "https://rioaguacielo.github.io", "http://localhost:8830"];
const FB_WEB_KEY = "AIzaSyDT_tE0gLrtGl-ZCS0DbmOxdVkIThvIki0"; // 공개 웹 키

async function adminStats(req, env) {
  const origin = req.headers.get("Origin") || "";
  const h = {
    "Access-Control-Allow-Origin": STATS_ORIGINS.includes(origin) ? origin : STATS_ORIGINS[0],
    "Access-Control-Allow-Headers": "Authorization",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };
  const out = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: h });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });

  // 1) 로그인한 사람 확인 (Firebase ID 토큰) → 2) admins 문서가 있어야 통과
  const byKey = env.BD_ADMIN_KEY && req.headers.get("x-admin-key") === env.BD_ADMIN_KEY; // 노바 점검용
  const idToken = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!idToken && !byKey) return out({ error: "login_required" }, 401);
  const who = byKey ? { users: [{ localId: "_key" }] } : await (await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_WEB_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken })
  })).json();
  const uid = who?.users?.[0]?.localId;
  if (!uid) return out({ error: "bad_token" }, 401);
  const tok = await googleToken(env, "https://www.googleapis.com/auth/cloud-platform");
  const P = env.FIREBASE_PROJECT_ID;
  const DOCS = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;
  const adm = await fetch(`${DOCS}/admins/${uid}`, { headers: { Authorization: "Bearer " + tok } });
  if (!byKey && !adm.ok) return out({ error: "not_admin" }, 403);

  // Firestore 개수 세기
  const count = async (from, where) => {
    const r = await fetch(`${DOCS}:runAggregationQuery`, {
      method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
      body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: { from: [from], ...(where ? { where } : {}) }, aggregations: [{ alias: "n", count: {} }] } })
    });
    const j = await r.json();
    return Number(j?.[0]?.result?.aggregateFields?.n?.integerValue ?? -1);
  };
  const eq = (path, v) => ({ fieldFilter: { field: { fieldPath: path }, op: "EQUAL", value: v } });

  // 로그인 계정 목록 (모든 계정을 읽어 앱별로 나눔)
  const users = [];
  for (let offset = 0; offset < 20000; offset += 500) {
    const r = await (await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${P}/accounts:query`, {
      method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
      body: JSON.stringify({ returnUserInfo: true, limit: "500", offset: String(offset) })
    })).json();
    const list = r.userInfo || [];
    users.push(...list);
    if (list.length < 500) break;
  }
  const kst = (ms) => new Date(Number(ms) + 9 * 3600e3).toISOString().slice(0, 10);
  const today = kst(Date.now());
  const days = [...Array(14)].map((_, i) => kst(Date.now() - i * 86400e3)).reverse();
  const group = (u) => {
    const id = u.localId || "";
    if (id.startsWith("tossbd_")) return "bd_toss";
    if (id.startsWith("toss_")) return "mbti_toss";
    if (id.startsWith("kakao_")) return "web_kakao";
    if (id.startsWith("naver_")) return "web_naver";
    return "web_google";
  };
  const groups = {};
  for (const u of users) {
    const g = group(u);
    const G = (groups[g] ||= { total: 0, newToday: 0, activeToday: 0, byDay: Object.fromEntries(days.map((d) => [d, 0])) });
    G.total++;
    const c = u.createdAt && kst(u.createdAt);
    if (c === today) G.newToday++;
    if (u.lastLoginAt && kst(u.lastLoginAt) === today) G.activeToday++;
    if (c in G.byDay) G.byDay[c]++;
  }

  const [mbtiProfiles, mbtiPosts, allPosts, bdUsers, bdPrivate, bdNotify, bdHomes] = await Promise.all([
    count({ collectionId: "users" }),
    count({ collectionId: "posts" }),
    count({ collectionId: "posts", allDescendants: true }),
    count({ collectionId: "bd_users" }),
    count({ collectionId: "bd_private" }),
    fetch(`${DOCS}:runQuery`, { method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "bd_private" }], where: eq("notify.on", { booleanValue: true }), select: { fields: [] } } }) })
      .then((r) => r.json()).then((rows) => (Array.isArray(rows) ? rows.filter((x) => x.document).length : -1)).catch(() => -1),
    count({ collectionId: "bd_homes" })
  ]);

  return out({
    at: new Date().toISOString(), today, days,
    accounts: { total: users.length, groups },
    mbti: { profiles: mbtiProfiles, posts: mbtiPosts },
    birthday: { loungeProfiles: bdUsers, backups: bdPrivate, notifyOn: bdNotify, minihomes: bdHomes, loungePosts: allPosts >= 0 && mbtiPosts >= 0 ? allPosts - mbtiPosts : -1 }
  });
}
