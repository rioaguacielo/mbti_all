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

export default {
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
  return binding.fetch(TOSS_API + path, init);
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
async function googleToken(env) {
  const now = Math.floor(Date.now() / 1000);
  const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({
    iss: env.FIREBASE_CLIENT_EMAIL, scope: "https://www.googleapis.com/auth/datastore",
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
