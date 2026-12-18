// MBTI 광장: Firebase가 설정돼 있으면 실제 서버, 아니면 이 기기에만 저장되는 미리보기 모드
const $ = (id) => document.getElementById(id);
const TYPE_LIST = Object.keys(TYPES);
const FB_VER = "10.12.2";
const REPORT_HIDE = 3;
const POST_MAX = 500;
const COMMENT_MAX = 300;
const COOLDOWN_MS = 15000;


const REASONS = ["욕설·비하", "스팸·광고", "연락처 등 개인정보 노출", "음란·불쾌한 내용", "기타"];

/* ---------- 공통 ---------- */
function groupOf(t) {
  if (t[1] === "N") return t[2] === "T" ? "NT" : "NF";
  return t[3] === "J" ? "SJ" : "SP";
}
function colorOf(t) { return GROUPS[groupOf(t)].color; }
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 2400);
}
function ago(ms) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return "방금";
  if (s < 3600) return Math.floor(s / 60) + "분 전";
  if (s < 86400) return Math.floor(s / 3600) + "시간 전";
  if (s < 86400 * 7) return Math.floor(s / 86400) + "일 전";
  const d = new Date(ms);
  return d.getMonth() + 1 + "월 " + d.getDate() + "일";
}
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function lastTestType() {
  try {
    const t = localStorage.getItem("mbti_all_last");
    return TYPES[t] ? t : null;
  } catch (e) { return null; }
}

/* ---------- 미리보기 저장소 ---------- */
function makeDemo() {
  const KEY = "mbti_square_demo_v1";
  const now = Date.now();
  const seed = {
    me: null,
    profile: null,
    posts: [
      { id: "s1", uid: "u1", nick: "새벽감성", type: "INFP", text: "오늘의 주제 보자마자 생각난 거: 혼자 있고 싶은데 외로운 건 싫은 이 모순… 다들 그래요?", createdAt: now - 1000 * 60 * 12, likeCount: 5, commentCount: 1, reportCount: 0 },
      { id: "s2", uid: "u2", nick: "계획왕", type: "ESTJ", text: "여행 엑셀 시트 30분 단위로 짜는 사람 저만 아니죠? 동선 최적화하는 게 제일 재밌어요.", createdAt: now - 1000 * 60 * 47, likeCount: 8, commentCount: 0, reportCount: 0 },
      { id: "s3", uid: "u3", nick: "아무말대잔치", type: "ENFP", text: "하고 싶은 게 너무 많아서 오늘도 아무것도 못 함 ㅋㅋㅋ 근데 행복함", createdAt: now - 1000 * 60 * 95, likeCount: 12, commentCount: 0, reportCount: 0 },
      { id: "s4", uid: "u4", nick: "조용한관찰자", type: "INTJ", text: "회의에서 결론 없이 1시간 지나가면 머리가 하얘집니다. 안건, 결론, 담당자. 이거면 되잖아요.", createdAt: now - 1000 * 60 * 60 * 5, likeCount: 9, commentCount: 0, reportCount: 0 },
      { id: "s5", uid: "u5", nick: "밥은먹었니", type: "ISFJ", text: "친구 생일 일주일 전부터 선물 고민하는 거 저만 그런가요 🎁", createdAt: now - 1000 * 60 * 60 * 26, likeCount: 6, commentCount: 0, reportCount: 0 }
    ],
    comments: { s1: [{ id: "c1", uid: "u5", nick: "밥은먹었니", type: "ISFJ", text: "완전 공감해요. 연락은 기다리는데 막상 오면 귀찮은 그 마음 ㅎㅎ", createdAt: now - 1000 * 60 * 5 }] },
    likes: {},
    reports: {},
    blocks: {}
  };
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)) || seed; } catch (e) { db = seed; }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
  let authCb = () => {}, postsCb = () => {};
  const commentCbs = {};
  const emitPosts = () => postsCb([...db.posts].sort((a, b) => b.createdAt - a.createdAt));
  const emitComments = (pid) => commentCbs[pid] && commentCbs[pid]([...(db.comments[pid] || [])]);
  const uid = () => db.me;
  const post = (pid) => db.posts.find((p) => p.id === pid);

  return {
    demo: true,
    onAuth(cb) { authCb = cb; setTimeout(() => cb(db.me ? { uid: db.me } : null), 0); },
    async login() { db.me = "me"; persist(); authCb({ uid: "me" }); },
    async logout() { db.me = null; persist(); authCb(null); },
    async getProfile() { return db.profile; },
    async saveProfile(p) { db.profile = p; persist(); },
    async isAdmin() { return false; },
    async loadBlocks() { return new Set(Object.keys(db.blocks)); },
    async block(other) { db.blocks[other] = 1; persist(); },
    watchPosts(cb) { postsCb = cb; emitPosts(); return () => {}; },
    async addPost(text) {
      db.posts.push({ id: "p" + Date.now(), uid: uid(), nick: db.profile.nick, type: db.profile.type, text, createdAt: Date.now(), likeCount: 0, commentCount: 0, reportCount: 0 });
      persist(); emitPosts();
    },
    async deletePost(pid) { db.posts = db.posts.filter((p) => p.id !== pid); persist(); emitPosts(); },
    async isLiked(pid) { return !!db.likes[pid]; },
    async setLike(pid, on) {
      const p = post(pid);
      if (!!db.likes[pid] === on) return;
      db.likes[pid] = on ? 1 : 0;
      p.likeCount += on ? 1 : -1;
      persist(); emitPosts();
    },
    watchComments(pid, cb) { commentCbs[pid] = cb; emitComments(pid); return () => delete commentCbs[pid]; },
    async addComment(pid, text) {
      (db.comments[pid] = db.comments[pid] || []).push({ id: "c" + Date.now(), uid: uid(), nick: db.profile.nick, type: db.profile.type, text, createdAt: Date.now() });
      post(pid).commentCount++;
      persist(); emitComments(pid); emitPosts();
    },
    async deleteComment(pid, cid) {
      db.comments[pid] = (db.comments[pid] || []).filter((c) => c.id !== cid);
      post(pid).commentCount--;
      persist(); emitComments(pid); emitPosts();
    },
    async report(pid) {
      if (db.reports[pid]) throw new Error("already");
      db.reports[pid] = 1;
      post(pid).reportCount++;
      persist(); emitPosts();
    }
  };
}

/* ---------- Firebase 저장소 ---------- */
async function makeFirebase(cfg) {
  const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
  const [{ initializeApp }, A, F] = await Promise.all([
    import(base + "firebase-app.js"),
    import(base + "firebase-auth.js"),
    import(base + "firebase-firestore.js")
  ]);
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  const { doc, collection, getDoc, getDocs, setDoc, addDoc, deleteDoc, query, orderBy, limit, onSnapshot, serverTimestamp, writeBatch, increment } = F;
  const me = () => auth.currentUser && auth.currentUser.uid;
  const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : Date.now());
  const likedCache = new Map();

  return {
    demo: false,
    onAuth(cb) { A.onAuthStateChanged(auth, cb); },
    async login() { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); },
    async loginCustom(token) { await A.signInWithCustomToken(auth, token); },
    async logout() { likedCache.clear(); await A.signOut(auth); },
    async getProfile() {
      const s = await getDoc(doc(db, "users", me()));
      return s.exists() ? s.data() : null;
    },
    async saveProfile(p) {
      const ref = doc(db, "users", me());
      const s = await getDoc(ref);
      await setDoc(ref, {
        nick: p.nick, type: p.type,
        createdAt: s.exists() ? s.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    },
    async isAdmin() {
      try { return (await getDoc(doc(db, "admins", me()))).exists(); } catch (e) { return false; }
    },
    async loadBlocks() {
      const s = await getDocs(collection(db, "users", me(), "blocks"));
      return new Set(s.docs.map((d) => d.id));
    },
    async block(other) { await setDoc(doc(db, "users", me(), "blocks", other), { at: serverTimestamp() }); },
    watchPosts(cb, onErr) {
      const q = query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(100));
      return onSnapshot(q, (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: ms(d.data().createdAt) }))), onErr);
    },
    async addPost(text, profile) {
      await addDoc(collection(db, "posts"), {
        uid: me(), nick: profile.nick, type: profile.type, text,
        createdAt: serverTimestamp(), likeCount: 0, commentCount: 0, reportCount: 0
      });
    },
    async deletePost(pid) { await deleteDoc(doc(db, "posts", pid)); },
    async isLiked(pid) {
      if (!me()) return false;
      if (likedCache.has(pid)) return likedCache.get(pid);
      const v = (await getDoc(doc(db, "posts", pid, "likes", me()))).exists();
      likedCache.set(pid, v);
      return v;
    },
    async setLike(pid, on) {
      const b = writeBatch(db);
      const likeRef = doc(db, "posts", pid, "likes", me());
      if (on) b.set(likeRef, { at: serverTimestamp() }); else b.delete(likeRef);
      b.update(doc(db, "posts", pid), { likeCount: increment(on ? 1 : -1) });
      // 목록이 저장 완료보다 먼저 다시 그려지므로 내 공감 상태를 먼저 바꿔 둬요
      const prev = likedCache.get(pid);
      likedCache.set(pid, on);
      try { await b.commit(); } catch (e) { if (prev === undefined) likedCache.delete(pid); else likedCache.set(pid, prev); throw e; }
    },
    watchComments(pid, cb) {
      const q = query(collection(db, "posts", pid, "comments"), orderBy("createdAt", "asc"), limit(200));
      return onSnapshot(q, (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: ms(d.data().createdAt) }))));
    },
    async addComment(pid, text, profile) {
      const b = writeBatch(db);
      b.set(doc(collection(db, "posts", pid, "comments")), {
        uid: me(), nick: profile.nick, type: profile.type, text, createdAt: serverTimestamp()
      });
      b.update(doc(db, "posts", pid), { commentCount: increment(1) });
      await b.commit();
    },
    async deleteComment(pid, cid) {
      const b = writeBatch(db);
      b.delete(doc(db, "posts", pid, "comments", cid));
      b.update(doc(db, "posts", pid), { commentCount: increment(-1) });
      await b.commit();
    },
    async report(pid, reason) {
      const b = writeBatch(db);
      b.set(doc(db, "posts", pid, "reports", me()), { reason, createdAt: serverTimestamp() });
      b.update(doc(db, "posts", pid), { reportCount: increment(1) });
      await b.commit();
    }
  };
}

/* ---------- 화면 ---------- */
const state = {
  api: null, user: null, profile: null, admin: false,
  blocks: new Set(), posts: [], filter: "all",
  open: new Set(), reveal: new Set(), unsubComments: {}, lastPostAt: 0
};

function avatar(type, small) {
  const a = el("span", "av" + (small ? " sm" : ""));
  a.innerHTML = faceSVG(type);
  a.title = type;
  return a;
}
function badge(type) {
  const b = el("span", "tbadge", type);
  b.style.setProperty("--tc", colorOf(type));
  return b;
}

function renderMe() {
  const box = $("me");
  box.innerHTML = "";
  if (!state.user) {
    const b = el("button", "pill", "로그인");
    b.addEventListener("click", login);
    box.appendChild(b);
    return;
  }
  if (!state.profile) {
    const b = el("button", "pill", "프로필 설정");
    b.addEventListener("click", openProfile);
    box.appendChild(b);
    return;
  }
  const chip = el("button", "me-chip");
  chip.appendChild(avatar(state.profile.type, true));
  chip.appendChild(el("span", "me-nick", state.profile.nick));
  chip.addEventListener("click", () => menu(chip, [
    ["이름·유형 바꾸기", openProfile],
    ["로그아웃", async () => { await state.api.logout(); toast("로그아웃했어요"); }]
  ]));
  box.appendChild(chip);
}

function renderFilters() {
  const box = $("filters");
  box.innerHTML = "";
  const items = [["all", "전체"]];
  if (state.profile) items.push(["mine", "내 유형 " + state.profile.type]);
  for (const g of ["NT", "NF", "SJ", "SP"]) items.push([g, GROUPS[g].name + " " + g]);
  TYPE_LIST.forEach((t) => items.push([t, t]));
  items.forEach(([k, label]) => {
    const b = el("button", "fchip" + (state.filter === k ? " on" : ""), label);
    b.setAttribute("role", "tab");
    if (TYPES[k]) b.style.setProperty("--tc", colorOf(k));
    else if (GROUPS[k]) b.style.setProperty("--tc", GROUPS[k].color);
    b.addEventListener("click", () => { state.filter = k; renderFilters(); renderFeed(); });
    box.appendChild(b);
  });
}

function renderCompose() {
  const box = $("compose");
  box.innerHTML = "";
  if (!state.user || !state.profile) {
    box.classList.add("locked");
    box.appendChild(el("p", "lock-t", state.user ? "광장에서 쓸 닉네임과 유형을 정해 주세요" : "로그인하면 글을 쓰고 공감·댓글을 달 수 있어요"));
    const b = el("button", "btn", state.user ? "프로필 설정하기" : (state.api.demo ? "미리보기로 들어가기" : "로그인하고 수다 떨기"));
    b.addEventListener("click", state.user ? openProfile : login);
    box.appendChild(b);
    return;
  }
  box.classList.remove("locked");
  const top = el("div", "c-top");
  top.appendChild(avatar(state.profile.type));
  const ta = el("textarea", "c-in");
  ta.maxLength = POST_MAX;
  ta.rows = 3;
  ta.placeholder = `${state.profile.type} ${state.profile.nick}님, 오늘은 무슨 이야기를 할까요?`;
  top.appendChild(ta);
  box.appendChild(top);
  const draft = sessionStorage.getItem("sq_draft");
  const bottom = el("div", "c-bot");
  const cnt = el("span", "c-cnt", "0 / " + POST_MAX);
  const send = el("button", "btn c-send", "올리기");
  send.disabled = true;
  ta.addEventListener("input", () => {
    cnt.textContent = ta.value.length + " / " + POST_MAX;
    send.disabled = !ta.value.trim();
  });
  send.addEventListener("click", async () => {
    const text = ta.value.trim();
    if (!text) return;
    const wait = state.lastPostAt + COOLDOWN_MS - Date.now();
    if (wait > 0) return toast(`${Math.ceil(wait / 1000)}초 뒤에 다시 올릴 수 있어요`);
    send.disabled = true;
    try {
      await state.api.addPost(text, state.profile);
      state.lastPostAt = Date.now();
      ta.value = "";
      cnt.textContent = "0 / " + POST_MAX;
      toast("올렸어요!");
    } catch (e) {
      console.error(e);
      toast("글을 올리지 못했어요. 잠시 뒤 다시 해 주세요");
      send.disabled = false;
    }
  });
  bottom.appendChild(cnt);
  bottom.appendChild(send);
  box.appendChild(bottom);
  if (draft) {
    sessionStorage.removeItem("sq_draft");
    ta.value = draft;
    ta.dispatchEvent(new Event("input"));
    setTimeout(() => { ta.focus(); box.scrollIntoView({ behavior: "smooth", block: "center" }); }, 200);
  }
}

function visiblePosts() {
  const f = state.filter;
  return state.posts.filter((p) => {
    if (state.blocks.has(p.uid)) return false;
    if (f === "all") return true;
    if (f === "mine") return state.profile && p.type === state.profile.type;
    if (GROUPS[f]) return groupOf(p.type) === f;
    return p.type === f;
  });
}

function needLogin() {
  if (state.user && state.profile) return false;
  toast(state.user ? "먼저 프로필을 설정해 주세요" : "로그인이 필요해요");
  if (state.user) openProfile(); else login();
  return true;
}

function postCard(p) {
  const card = el("article", "post card");
  card.style.setProperty("--tc", colorOf(p.type));
  const mine = state.user && p.uid === state.user.uid;

  const head = el("div", "p-head");
  head.appendChild(avatar(p.type));
  const who = el("div", "p-who");
  const line1 = el("div", "p-l1");
  line1.appendChild(el("b", "p-nick", p.nick));
  line1.appendChild(badge(p.type));
  who.appendChild(line1);
  who.appendChild(el("span", "p-time", ago(p.createdAt) + " · " + TYPES[p.type].nick));
  head.appendChild(who);
  const more = el("button", "p-more", "⋯");
  more.setAttribute("aria-label", "더보기");
  more.addEventListener("click", () => {
    const items = [];
    if (mine || state.admin) items.push(["삭제", () => removePost(p)]);
    if (!mine) {
      items.push(["신고", () => openReport(p)]);
      items.push(["이 사람 글 안 보기", () => blockUser(p)]);
    }
    menu(more, items);
  });
  head.appendChild(more);
  card.appendChild(head);

  const hidden = p.reportCount >= REPORT_HIDE && !state.reveal.has(p.id);
  if (hidden) {
    const h = el("div", "p-hidden");
    h.appendChild(el("span", null, state.admin ? `신고 ${p.reportCount}건으로 가려진 글이에요` : "신고가 많아 가려진 글이에요"));
    const show = el("button", "link-s", "보기");
    show.addEventListener("click", () => { state.reveal.add(p.id); renderFeed(); });
    h.appendChild(show);
    card.appendChild(h);
    return card;
  }

  card.appendChild(el("p", "p-text", p.text));
  if (state.admin && p.reportCount > 0) card.appendChild(el("p", "p-flag", `신고 ${p.reportCount}건`));

  const act = el("div", "p-act");
  const like = el("button", "act like", "");
  const setLikeUI = (on, n) => {
    like.classList.toggle("on", on);
    like.textContent = (on ? "♥ " : "♡ ") + "공감 " + n;
  };
  setLikeUI(false, p.likeCount);
  if (state.user) state.api.isLiked(p.id).then((v) => setLikeUI(v, p.likeCount)).catch(() => {});
  like.addEventListener("click", async () => {
    if (needLogin()) return;
    const on = !like.classList.contains("on");
    setLikeUI(on, p.likeCount + (on ? 1 : -1));
    try { await state.api.setLike(p.id, on); } catch (e) {
      console.error(e);
      setLikeUI(!on, p.likeCount);
      toast("공감을 반영하지 못했어요");
    }
  });
  const cm = el("button", "act", "💬 댓글 " + p.commentCount);
  cm.addEventListener("click", () => {
    if (state.open.has(p.id)) state.open.delete(p.id); else state.open.add(p.id);
    renderFeed();
  });
  act.appendChild(like);
  act.appendChild(cm);
  card.appendChild(act);

  if (state.open.has(p.id)) card.appendChild(commentBox(p));
  return card;
}

function commentBox(p) {
  const box = el("div", "cm");
  const list = el("div", "cm-list");
  box.appendChild(list);
  const draw = (items) => {
    list.innerHTML = "";
    const vis = items.filter((c) => !state.blocks.has(c.uid));
    if (!vis.length) list.appendChild(el("p", "cm-empty", "첫 댓글을 남겨 보세요"));
    vis.forEach((c) => {
      const row = el("div", "cm-row");
      row.appendChild(avatar(c.type, true));
      const body = el("div", "cm-body");
      const l1 = el("div", "p-l1");
      l1.appendChild(el("b", "p-nick", c.nick));
      l1.appendChild(badge(c.type));
      l1.appendChild(el("span", "p-time", ago(c.createdAt)));
      body.appendChild(l1);
      body.appendChild(el("p", "cm-text", c.text));
      row.appendChild(body);
      if ((state.user && c.uid === state.user.uid) || state.admin) {
        const del = el("button", "cm-del", "삭제");
        del.addEventListener("click", async () => {
          if (!confirm("댓글을 지울까요?")) return;
          try { await state.api.deleteComment(p.id, c.id); } catch (e) { toast("지우지 못했어요"); }
        });
        row.appendChild(del);
      }
      list.appendChild(row);
    });
  };
  if (state.unsubComments[p.id]) state.unsubComments[p.id]();
  state.unsubComments[p.id] = state.api.watchComments(p.id, (items) => {
    draw(items);
  });

  const form = el("form", "cm-form");
  const inp = el("input", "cm-in");
  inp.maxLength = COMMENT_MAX;
  inp.placeholder = state.profile ? "댓글 달기" : "로그인하고 댓글 달기";
  const send = el("button", "cm-send", "등록");
  send.type = "submit";
  form.appendChild(inp);
  form.appendChild(send);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (needLogin()) return;
    const text = inp.value.trim();
    if (!text) return;
    send.disabled = true;
    try {
      await state.api.addComment(p.id, text, state.profile);
      inp.value = "";
    } catch (err) { console.error(err); toast("댓글을 달지 못했어요"); }
    send.disabled = false;
  });
  box.appendChild(form);
  return box;
}

function renderFeed() {
  const feed = $("feed");
  const keepOpen = document.activeElement && document.activeElement.classList.contains("cm-in");
  if (keepOpen) return; // 댓글 입력 중에는 화면을 다시 그리지 않음
  feed.innerHTML = "";
  for (const id of Object.keys(state.unsubComments)) {
    if (!state.open.has(id)) { state.unsubComments[id](); delete state.unsubComments[id]; }
  }
  const list = visiblePosts();
  list.forEach((p) => feed.appendChild(postCard(p)));
  $("empty").hidden = list.length > 0;
  $("empty").textContent = state.filter === "all"
    ? "아직 글이 없어요. 첫 수다를 열어 주세요!"
    : "이 유형의 글은 아직 없어요. 먼저 말을 걸어 보세요!";
}

/* ---------- 메뉴·대화상자 ---------- */
function menu(anchor, items) {
  document.querySelectorAll(".pop").forEach((m) => m.remove());
  if (!items.length) return;
  const pop = el("div", "pop");
  items.forEach(([label, fn]) => {
    const b = el("button", null, label);
    b.addEventListener("click", () => { pop.remove(); fn(); });
    pop.appendChild(b);
  });
  document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.top = window.scrollY + r.bottom + 6 + "px";
  pop.style.left = Math.max(12, Math.min(window.scrollX + r.right - pop.offsetWidth, window.innerWidth - pop.offsetWidth - 12)) + "px";
  setTimeout(() => document.addEventListener("click", function off(e) {
    if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener("click", off); }
  }), 0);
}

let pickedType = null;
function openProfile() {
  const dlg = $("profileDlg");
  const last = lastTestType();
  pickedType = (state.profile && state.profile.type) || last;
  $("nickIn").value = state.profile ? state.profile.nick : "";
  $("typeHint").textContent = last && !state.profile ? `검사 결과(${last})로 골라 두었어요. 바꿔도 돼요.` : "";
  $("profileErr").textContent = "";
  const pick = $("typePick");
  pick.innerHTML = "";
  TYPE_LIST.forEach((t) => {
    const b = el("button", "tp" + (t === pickedType ? " on" : ""), t);
    b.type = "button";
    b.style.setProperty("--tc", colorOf(t));
    b.addEventListener("click", () => {
      pickedType = t;
      pick.querySelectorAll(".tp").forEach((x) => x.classList.toggle("on", x.textContent === t));
    });
    pick.appendChild(b);
  });
  dlg.showModal();
}

async function saveProfile(e) {
  e.preventDefault();
  const nick = $("nickIn").value.trim();
  if (nick.length < 2 || nick.length > 12) return ($("profileErr").textContent = "닉네임은 2~12자로 써 주세요");
  if (!pickedType) return ($("profileErr").textContent = "유형을 골라 주세요. 모르면 검사부터 해 보세요!");
  $("profileSave").disabled = true;
  try {
    await state.api.saveProfile({ nick, type: pickedType });
    state.profile = { nick, type: pickedType };
    $("profileDlg").close();
    toast("저장했어요");
    renderAll();
  } catch (err) {
    console.error(err);
    $("profileErr").textContent = "저장하지 못했어요. 잠시 뒤 다시 해 주세요";
  }
  $("profileSave").disabled = false;
}

let reportTarget = null;
function openReport(p) {
  if (needLogin()) return;
  reportTarget = p;
  const box = $("reasons");
  box.innerHTML = "";
  REASONS.forEach((r, i) => {
    const lab = el("label", "rsn");
    const inp = el("input");
    inp.type = "radio";
    inp.name = "reason";
    inp.value = r;
    if (i === 0) inp.checked = true;
    lab.appendChild(inp);
    lab.appendChild(el("span", null, r));
    box.appendChild(lab);
  });
  $("reportDlg").showModal();
}

async function sendReport(e) {
  e.preventDefault();
  const reason = (document.querySelector('input[name="reason"]:checked') || {}).value || "기타";
  $("reportDlg").close();
  try {
    await state.api.report(reportTarget.id, reason);
    toast("신고했어요. 확인 후 조치할게요");
  } catch (err) {
    toast("이미 신고한 글이에요");
  }
}

async function removePost(p) {
  if (!confirm("이 글을 지울까요?")) return;
  try { await state.api.deletePost(p.id); toast("지웠어요"); } catch (e) { toast("지우지 못했어요"); }
}

async function blockUser(p) {
  if (needLogin()) return;
  if (!confirm(`${p.nick}님의 글과 댓글을 더 이상 보지 않을까요?`)) return;
  try {
    await state.api.block(p.uid);
    state.blocks.add(p.uid);
    renderFeed();
    toast("이제 이 사람 글은 안 보여요");
  } catch (e) { toast("처리하지 못했어요"); }
}

function login() {
  const social = window.SOCIAL_AUTH_URL;
  if (state.api.demo || !social) return loginGoogle();
  $("loginDlg").showModal();
}

function loginSocial(provider) {
  const arr = new Uint8Array(18);
  crypto.getRandomValues(arr);
  const st = btoa(String.fromCharCode(...arr)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  sessionStorage.setItem("sq_state", st);
  location.href = window.SOCIAL_AUTH_URL.replace(/\/$/, "") + "/" + provider + "/start?state=" + st;
}

async function handleSocialReturn() {
  if (!location.hash || state.api.demo) return;
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has("ct") && !h.has("error")) return;
  const expected = sessionStorage.getItem("sq_state");
  sessionStorage.removeItem("sq_state");
  history.replaceState(null, "", location.pathname + location.search);
  if (h.get("error")) {
    const r = sessionStorage.getItem("sq_return");
    sessionStorage.removeItem("sq_return");
    if (r && r.startsWith(location.origin)) return location.replace(r);
    if (h.get("error") !== "cancelled") toast("로그인하지 못했어요. 다시 해 주세요");
    return;
  }
  const ret = sessionStorage.getItem("sq_return");
  sessionStorage.removeItem("sq_return");
  const goBack = () => {
    if (ret && ret.startsWith(location.origin + location.pathname.replace(/[^/]*$/, ""))) location.replace(ret);
  };
  if (!expected || h.get("state") !== expected) { toast("로그인 확인에 실패했어요. 다시 해 주세요"); return goBack(); }
  try { await state.api.loginCustom(h.get("ct")); } catch (e) {
    console.error(e);
    toast("로그인하지 못했어요. 다시 해 주세요");
  }
  goBack();
}

async function loginGoogle() {
  try { await state.api.login(); } catch (e) {
    console.error(e);
    if (e && e.code === "auth/popup-closed-by-user") return;
    toast("로그인하지 못했어요. 팝업 차단을 확인해 주세요");
  }
}

function renderAll() {
  renderMe();
  renderFilters();
  renderCompose();
  renderFeed();
}

/* ---------- 시작 ---------- */
async function init() {
  $("topic").textContent = todayTopic();

  const cfg = window.FIREBASE_CONFIG;
  try {
    state.api = cfg ? await makeFirebase(cfg) : makeDemo();
  } catch (e) {
    console.error(e);
    $("demoNote").hidden = false;
    $("demoNote").textContent = "광장 서버에 연결하지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.";
    return;
  }
  $("demoNote").hidden = !state.api.demo;

  const qs = new URLSearchParams(location.search);
  const f = (qs.get("t") || "").toUpperCase();
  if (TYPES[f]) state.filter = f;

  $("profileForm").addEventListener("submit", saveProfile);
  $("profileCancel").addEventListener("click", () => $("profileDlg").close());
  $("reportForm").addEventListener("submit", sendReport);
  $("reportCancel").addEventListener("click", () => $("reportDlg").close());
  $("loginGoogle").addEventListener("click", () => { $("loginDlg").close(); loginGoogle(); });
  $("loginKakao").addEventListener("click", () => loginSocial("kakao"));
  $("loginNaver").addEventListener("click", () => loginSocial("naver"));
  $("loginCancel").addEventListener("click", () => $("loginDlg").close());
  handleSocialReturn();

  state.api.onAuth(async (u) => {
    state.user = u;
    state.profile = null;
    state.admin = false;
    state.blocks = new Set();
    if (u) {
      try {
        state.profile = await state.api.getProfile();
        state.admin = await state.api.isAdmin();
        state.blocks = await state.api.loadBlocks();
      } catch (e) { console.error(e); }
      if (!state.profile) openProfile();
    }
    renderAll();
  });

  state.api.watchPosts((posts) => {
    state.posts = posts;
    renderFeed();
  }, (err) => {
    console.error(err);
    toast("글을 불러오지 못했어요");
  });
  renderAll();
}

init();

/* 앱 설치(PWA) */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
