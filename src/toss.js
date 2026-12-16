// 토스 앱 기능 연결 (window.TOSS). 일반 브라우저에서는 inToss=false로 동작해요.
import { TossAuth, appLogin, Share, getTossShareLink, share, saveBase64Data, getOperationalEnvironment } from "@apps-in-toss/web-framework";

const inToss = (() => { try { return !!getOperationalEnvironment(); } catch (e) { return false; } })();

window.TOSS = {
  inToss,
  async login() {
    try { return await TossAuth.login(); } catch (e) { if (e && /not a function|undefined/i.test(e.message || "")) return await appLogin(); throw e; }
  },
  async link(path) {
    const p = "intoss://modu-mbti" + (path || "");
    try { return await Share.createLink({ path: p }); } catch (e) { return await getTossShareLink(p); }
  },
  async send(message) {
    try { return await Share.sendMessage({ message }); } catch (e) { return await share({ message }); }
  },
  async saveImage(base64, fileName) {
    return await saveBase64Data({ data: base64, fileName, mimeType: "image/png" });
  }
};
