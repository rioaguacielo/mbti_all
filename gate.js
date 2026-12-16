// 결과 화면용 로그인·저장·광장 미리보기 (index.html)
const cfg = window.FIREBASE_CONFIG;

const gate = {
  user: undefined, // undefined=확인 중, null=로그아웃
  async loginToss() { throw new Error("not_ready"); },
  async saveResult() {},
  async latestPosts() { return []; }
};
window.MBTI_GATE = gate;

function emit() { window.dispatchEvent(new CustomEvent("mbti-auth")); }

async function init() {
  if (!cfg) { gate.user = null; gate.demo = true; emit(); return; }
  try {
    const { initializeApp, A, F } = await import("./vendor/firebase.js");
    const app = initializeApp(cfg);
    const auth = A.getAuth(app);
    const db = F.getFirestore(app);

    gate.loginToss = async () => {
      const T = window.TOSS;
      if (!T || !T.inToss) throw new Error("not_in_toss");
      const { authorizationCode, referrer } = await T.login();
      const r = await fetch(window.SOCIAL_AUTH_URL.replace(/\/$/, "") + "/toss/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorizationCode, referrer })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.token) throw new Error(j.error || "login_failed");
      await A.signInWithCustomToken(auth, j.token);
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
