// 앱 껍데기만 저장해 두고, 화면 파일은 항상 새 버전을 먼저 받아 와요.
// Firebase(글·로그인)와 외부 글꼴은 건드리지 않아요.
const CACHE = "mbti-all-v15";
const SHELL = [
  "./", "./index.html", "./square.html",
  "./style.css", "./square.css",
  "./data.js", "./app.js", "./square.js", "./gate.js", "./share.js", "./inapp.js", "./theme.css", "./firebase-config.js",
  "./icons/icon-192-v2.png", "./icons/icon-512-v2.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // 네트워크 먼저, 안 되면 저장본
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match("./index.html")))
  );
});
