// 결과 화면용 로그인·저장·광장 미리보기 (index.html)
const FB_VER = "10.12.2";
const cfg = window.FIREBASE_CONFIG;
const SOCIAL = window.SOCIAL_AUTH_URL;

const gate = {
  user: undefined, // undefined=확인 중, null=로그아웃
  async loginGoogle() {},
  loginSocial(provider) {
    const arr = new Uint8Array(18);
    crypto.getRandomValues(arr);
    const st = btoa(String.fromCharCode(...arr)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    sessionStorage.setItem("sq_state", st);
    sessionStorage.setItem("sq_return", location.href);
    location.href = SOCIAL.replace(/\/$/, "") + "/" + provider + "/start?state=" + st;
  },
  async saveResult() {},
  async latestPosts() { return []; }
};
window.MBTI_GATE = gate;

function emit() { window.dispatchEvent(new CustomEvent("mbti-auth")); }

async function init() {
  if (!cfg) { gate.user = null; gate.demo = true; emit(); return; }
  try {
    const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
    const [{ initializeApp }, A, F] = await Promise.all([
      import(base + "firebase-app.js"),
      import(base + "firebase-auth.js"),
      import(base + "firebase-firestore.js")
    ]);
    const app = initializeApp(cfg);
    const auth = A.getAuth(app);
    const db = F.getFirestore(app);

    gate.loginGoogle = async () => {
      try { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); }
      catch (e) { if (e.code !== "auth/popup-closed-by-user") alert("로그인하지 못했어요. 팝업 차단을 확인해 주세요."); }
    };

    gate.saveResult = async (type, pct) => {
      const u = auth.currentUser;
      if (!u || !pct) return;
      const key = `mbti_saved_${u.uid}_${type}_${pct.EI}-${pct.SN}-${pct.TF}-${pct.JP}`;
      if (localStorage.getItem(key)) return;
      try {
        await F.addDoc(F.collection(db, "users", u.uid, "results"), {
          type, pct, createdAt: F.serverTimestamp()
        });
        localStorage.setItem(key, "1");
      } catch (e) { console.warn("결과 저장 실패", e); }
    };

    gate.latestPosts = async (type, n) => {
      const q = F.query(F.collection(db, "posts"), F.orderBy("createdAt", "desc"), F.limit(60));
      const s = await F.getDocs(q);
      return s.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => p.type === type && (p.reportCount || 0) < 3)
        .slice(0, n);
    };

    A.onAuthStateChanged(auth, (u) => { gate.user = u; emit(); });
  } catch (e) {
    console.error(e);
    gate.user = null;
    gate.offline = true;
    emit();
  }
}
init();
