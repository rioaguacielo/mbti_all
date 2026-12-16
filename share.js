/* 공유하기 (토스 버전): 토스 공유 링크(intoss://)를 만들어 토스 공유창으로 보내요 */
(function () {
  function toast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove("show"), 2000);
  }

  let busy = false;
  async function open(d) {
    if (busy) return;
    busy = true;
    try {
      const T = window.TOSS;
      if (T && T.inToss) {
        let link = "";
        try { link = await T.link(d.path || ""); } catch (e) {}
        await T.send(d.text + (link ? "\n" + link : ""));
        return;
      }
      // 토스 밖(개발용 브라우저)에서는 휴대폰 공유창이나 복사로 대신해요
      if (navigator.share) { try { await navigator.share({ text: d.text }); } catch (e) {} }
      else { try { await navigator.clipboard.writeText(d.text); toast("문구를 복사했어요"); } catch (e) {} }
    } catch (e) {
      toast("공유하지 못했어요. 잠시 뒤 다시 해 주세요");
    } finally { busy = false; }
  }

  window.MBTI_SHARE = { open };
})();
