// MBTI 광장 카카오·네이버 로그인 중계 서버 (Cloudflare Workers)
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
        default: return new Response("MBTI 광장 로그인 서버", { status: 200 });
      }
    } catch (e) {
      return back(env, { error: "login_failed" });
    }
  }
};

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
  const u = new URL(env.RETURN_URL);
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
