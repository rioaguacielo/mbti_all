/* 공유하기: 카카오톡 · 라인 · 링크 복사 · 다른 앱 */
(function () {
  const BASE = "https://omnicanvas.kr/mbti_all/";
  const KAKAO_SDK = "https://t1.kakaocdn.net/kakao_js_sdk/2.8.4/kakao.min.js";
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  let sheet, data, kakaoP;

  const css = `
  .sh-dim{position:fixed;inset:0;background:rgba(20,18,30,.45);z-index:9000;display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity .2s}
  .sh-dim.on{opacity:1}
  .sh-box{width:100%;max-width:480px;background:#fff;border-radius:24px 24px 0 0;padding:22px 20px calc(22px + env(safe-area-inset-bottom));transform:translateY(30px);transition:transform .2s;font-family:inherit;color:#1C1A27}
  .sh-dim.on .sh-box{transform:none}
  .sh-box h3{margin:0 0 4px;font-size:18px;font-weight:800}
  .sh-box p{margin:0 0 18px;font-size:14px;color:#6B6878}
  .sh-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
  .sh-grid button{border:0;background:none;padding:6px 0;display:flex;flex-direction:column;align-items:center;gap:8px;font:inherit;font-size:13px;font-weight:600;color:#1C1A27;cursor:pointer}
  .sh-ic{width:56px;height:56px;border-radius:18px;display:grid;place-items:center;font-size:26px;font-weight:900}
  .sh-close{margin-top:18px;width:100%;border:0;background:#F4F1EC;border-radius:14px;padding:14px;font:inherit;font-weight:700;cursor:pointer}
  .sh-toast{position:fixed;left:50%;bottom:40px;transform:translateX(-50%);background:#1C1A27;color:#fff;padding:12px 18px;border-radius:99px;font-size:14px;z-index:9100}`;

  function toast(msg) {
    const t = document.createElement("div");
    t.className = "sh-toast"; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2000);
  }

  function loadKakao() {
    if (!window.KAKAO_JS_KEY) return Promise.reject(new Error("no key"));
    if (kakaoP) return kakaoP;
    kakaoP = new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = KAKAO_SDK; s.crossOrigin = "anonymous";
      s.onload = () => { try { if (!Kakao.isInitialized()) Kakao.init(window.KAKAO_JS_KEY); ok(Kakao); } catch (e) { no(e); } };
      s.onerror = () => { kakaoP = null; no(new Error("load")); };
      document.head.appendChild(s);
    });
    return kakaoP;
  }

  async function copy() {
    const text = data.text + "\n" + data.url;
    try { await navigator.clipboard.writeText(text); toast("링크를 복사했어요. 친구에게 붙여넣기 하세요"); }
    catch (e) { prompt("아래 링크를 복사하세요", data.url); }
  }

  async function native() {
    if (navigator.share) {
      try { await navigator.share({ title: data.title, text: data.text, url: data.url }); } catch (e) {}
    } else copy();
  }

  async function kakao() {
    try {
      const K = await loadKakao();
      K.Share.sendDefault({
        objectType: "feed",
        content: {
          title: data.title,
          description: data.desc,
          imageUrl: data.image,
          imageWidth: 1200, imageHeight: 630,
          link: { mobileWebUrl: data.url, webUrl: data.url },
        },
        buttons: [
          { title: data.btn || "보러 가기", link: { mobileWebUrl: data.url, webUrl: data.url } },
          { title: "나도 검사하기", link: { mobileWebUrl: BASE, webUrl: BASE } },
        ],
      });
    } catch (e) {
      // 카카오 키가 없거나 SDK를 못 불러오면 휴대폰 공유창/복사로 대신
      if (isMobile && navigator.share) native(); else copy();
    }
  }

  function line() {
    const u = "https://social-plugins.line.me/lineit/share?url=" + encodeURIComponent(data.url);
    window.open(u, "_blank", "noopener");
  }

  function build() {
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    sheet = document.createElement("div");
    sheet.className = "sh-dim"; sheet.hidden = true;
    sheet.innerHTML = `<div class="sh-box" role="dialog" aria-modal="true" aria-labelledby="shT">
      <h3 id="shT">친구에게 공유하기</h3><p id="shD"></p>
      <div class="sh-grid">
        <button data-sh="kakao"><span class="sh-ic" style="background:#FEE500;color:#191600">💬</span>카카오톡</button>
        <button data-sh="line"><span class="sh-ic" style="background:#06C755;color:#fff;font-size:15px">LINE</span>라인</button>
        <button data-sh="copy"><span class="sh-ic" style="background:#EEF0FF">🔗</span>링크 복사</button>
        <button data-sh="more"><span class="sh-ic" style="background:#F4F1EC">⋯</span>다른 앱</button>
      </div>
      <button class="sh-close">닫기</button></div>`;
    document.body.appendChild(sheet);
    sheet.addEventListener("click", (e) => {
      if (e.target === sheet || e.target.closest(".sh-close")) return close();
      const b = e.target.closest("[data-sh]"); if (!b) return;
      ({ kakao, line, copy, more: native })[b.dataset.sh]();
      close();
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) close(); });
  }

  function close() { sheet.classList.remove("on"); setTimeout(() => (sheet.hidden = true), 200); }

  function open(d) {
    if (!sheet) build();
    data = Object.assign({ title: "MBTI 성격 유형 검사", desc: "", text: "", url: BASE, image: BASE + "img/share/default.png" }, d);
    if (!data.text) data.text = data.title;
    sheet.querySelector("#shD").textContent = data.hint || "카카오톡, 라인으로 보내거나 링크를 복사할 수 있어요.";
    sheet.hidden = false;
    requestAnimationFrame(() => sheet.classList.add("on"));
    if (window.KAKAO_JS_KEY) loadKakao().catch(() => {});
  }

  window.MBTI_SHARE = { open, BASE };
})();
