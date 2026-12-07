/* 카카오톡·라인·인스타 등 앱 안 브라우저 대응: 구글은 앱 안 브라우저 로그인을 막아서 바깥 브라우저로 열어 준다 */
(function () {
  const ua = navigator.userAgent || "";
  const kakao = /KAKAOTALK/i.test(ua);
  const line = /\bLine\//i.test(ua);
  const inApp = kakao || line || /NAVER\(inapp|Instagram|FBAN|FBAV|DaumApps|everytimeApp|; wv\)/i.test(ua);
  window.IN_APP = inApp;

  function openExternal() {
    const url = location.href;
    if (kakao) { location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(url); return; }
    if (line) { location.href = url + (url.includes("?") ? "&" : "?") + "openExternalBrowser=1"; return; }
    if (/Android/i.test(ua)) {
      location.href = "intent://" + url.replace(/^https?:\/\//, "") + "#Intent;scheme=https;package=com.android.chrome;end";
      return;
    }
    alert("구글 로그인은 이 앱 안에서는 막혀 있어요.\n오른쪽 위(또는 아래) 메뉴에서 'Safari로 열기' 또는 '다른 브라우저로 열기'를 눌러 주세요.\n카카오·네이버 로그인은 여기서 바로 할 수 있어요.");
  }
  window.openExternalBrowser = openExternal;

  if (!inApp) return;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("#loginGoogle, [data-login='google']");
    if (!b) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    openExternal();
  }, true);
})();
