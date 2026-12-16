(() => {
  const $ = (id) => document.getElementById(id);
  const STORE = "mbti_all_v2";
  const N = QUESTIONS.length;
  const PER_AXIS = N / 4;
  const DOT_K = [1, 0.84, 0.7, 0.58, 0.7, 0.84, 1];

  const ALL = QUESTIONS.concat(QUESTIONS2);
  const ANS = "mbti_all_ans"; // 기본 48문항 응답(심층검사에 이어 쓰기)
  let QS = QUESTIONS;  // 지금 풀고 있는 문항 묶음
  let deep = false;    // 심층검사 중인지
  let minIdx = 0;      // 뒤로 갈 수 있는 첫 문항
  let idx = 0;
  let answers = new Array(N).fill(null);
  let current = null; // { type, pct } 지금 보고 있는 결과
  let busy = false;

  /* ---------- 공통 ---------- */
  function show(id) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    $(id).classList.add("active");
    document.body.dataset.screen = id;
    window.scrollTo({ top: 0 });
  }

  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 2200);
  }

  function groupOf(type) {
    if (type[1] === "N") return type[2] === "T" ? "NT" : "NF";
    return type[3] === "J" ? "SJ" : "SP";
  }

  function hardOf(type) {
    const flip = { E: "I", I: "E", S: "N", N: "S", T: "F", F: "T", J: "P", P: "J" };
    const opposite = type.split("").map((c) => flip[c]).join("");
    const second = type[0] + flip[type[1]] + flip[type[2]] + type[3];
    return [opposite, second];
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ idx, answers, deep, minIdx })); } catch (e) {}
  }
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; }
  }
  function clearSave() {
    try { localStorage.removeItem(STORE); } catch (e) {}
  }

  /* ---------- 문항 ---------- */
  function buildScale() {
    const scale = $("scale");
    scale.innerHTML = "";
    DOT_K.forEach((k, i) => {
      const b = document.createElement("button");
      b.className = "dot";
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-label", ["전혀 아니다", "아니다", "약간 아니다", "보통", "약간 그렇다", "그렇다", "매우 그렇다"][i]);
      b.style.setProperty("--k", k);
      b.style.setProperty("--dc", i < 3 ? "var(--left)" : i > 3 ? "var(--right)" : "#B8B4C2");
      b.addEventListener("click", () => pick(i - 3));
      scale.appendChild(b);
    });
  }

  function render() {
    const q = QS[idx];
    const T = QS.length;
    $("qNum").textContent = (deep ? "심층 Q" : "Q") + (idx + 1);
    $("qText").textContent = q.t;
    $("count").textContent = idx + 1 + " / " + T;
    $("bar").style.width = (idx / T) * 100 + "%";
    $("backBtn").disabled = idx <= minIdx;
    [...$("scale").children].forEach((d, i) => {
      const on = answers[idx] === i - 3;
      d.classList.toggle("on", on);
      d.setAttribute("aria-checked", on);
    });
    const card = $("qCard");
    card.classList.remove("swap");
    void card.offsetWidth;
    card.classList.add("swap");
  }

  function pick(v) {
    if (busy) return;
    answers[idx] = v;
    save();
    [...$("scale").children].forEach((d, i) => d.classList.toggle("on", i - 3 === v));
    busy = true;
    setTimeout(() => {
      busy = false;
      if (idx < QS.length - 1) {
        idx++;
        save();
        render();
      } else {
        $("bar").style.width = "100%";
        finish();
      }
    }, 260);
  }

  function start(resume) {
    if (!resume) {
      QS = QUESTIONS; deep = false; minIdx = 0;
      idx = 0;
      answers = new Array(N).fill(null);
      clearSave();
    }
    history.replaceState(null, "", location.pathname);
    history.pushState({ quiz: 1 }, "", location.pathname);
    show("quiz");
    render();
  }

  // 심층검사: 기본 응답이 있으면 49번부터, 없으면 96문항 처음부터
  function startDeep() {
    let base = null;
    try { base = JSON.parse(localStorage.getItem(ANS)); } catch (e) {}
    QS = ALL; deep = true;
    if (Array.isArray(base) && base.length === N && base.every((x) => x !== null)) {
      answers = base.concat(new Array(QUESTIONS2.length).fill(null));
      idx = minIdx = N;
    } else {
      answers = new Array(ALL.length).fill(null);
      idx = minIdx = 0;
    }
    save();
    history.replaceState(null, "", location.pathname);
    history.pushState({ quiz: 1 }, "", location.pathname);
    show("quiz");
    render();
  }

  /* ---------- 채점 ---------- */
  function score() {
    const sum = { EI: 0, SN: 0, TF: 0, JP: 0 };
    const per = QS.length / 4;
    QS.forEach((q, i) => {
      const v = answers[i] || 0;
      sum[q.a] += q.p === AXES[q.a].left ? v : -v;
    });
    const pct = {};
    let type = "";
    for (const a of ["EI", "SN", "TF", "JP"]) {
      const left = Math.round(50 + (sum[a] / (per * 3)) * 50);
      pct[a] = left;
      type += left > 50 ? AXES[a].left : AXES[a].right;
    }
    return { type, pct };
  }

  function finish() {
    const r = score();
    const wasDeep = deep;
    clearSave();
    try {
      if (!wasDeep) localStorage.setItem(ANS, JSON.stringify(answers));
      localStorage.setItem("mbti_all_last_deep", wasDeep ? "1" : "");
      localStorage.setItem("mbti_all_last", r.type);
      localStorage.setItem("mbti_all_last_p", JSON.stringify(r.pct));
    } catch (e) {}
    document.querySelector(".loading-text").textContent = `응답 ${QS.length}개를 분석하고 있어요…`;
    show("loading");
    setTimeout(() => {
      showResult(r.type, r.pct, { deep: wasDeep, mine: true });
      history.replaceState(null, "", "?r=" + r.type + "&p=" + ["EI", "SN", "TF", "JP"].map((a) => r.pct[a]).join("-") + (wasDeep ? "&d=1" : ""));
      QS = QUESTIONS; deep = false; minIdx = 0;
    }, 1500);
  }

  /* ---------- 캐릭터 ---------- */
  function charSVG(type, color) {
    const E = type[0] === "E", N = type[1] === "N", F = type[2] === "F", J = type[3] === "J";
    const eyes = E
      ? `<circle cx="57" cy="76" r="9" fill="#1C1A27"/><circle cx="93" cy="76" r="9" fill="#1C1A27"/>
         <circle cx="60" cy="72" r="3" fill="#fff"/><circle cx="96" cy="72" r="3" fill="#fff"/>`
      : `<path d="M48 78 q9 -9 18 0" stroke="#1C1A27" stroke-width="5" fill="none" stroke-linecap="round"/>
         <path d="M84 78 q9 -9 18 0" stroke="#1C1A27" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    const mouth = F
      ? `<path d="M62 98 q13 14 26 0" fill="#1C1A27"/><path d="M68 103 q7 5 14 0" fill="#FB7185"/>`
      : `<path d="M64 101 q12 5 24 -3" stroke="#1C1A27" stroke-width="4.5" fill="none" stroke-linecap="round"/>`;
    const top = N
      ? `<path d="M75 18 C75 8 80 2 86 -2" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>
         <path d="M86 -2 l3 6 6 1 -4.5 4 1 6 -5.5 -3 -5.5 3 1 -6 -4.5 -4 6 -1z" fill="#FDE047"/>`
      : `<path d="M54 20 q21 -14 42 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    const deco = J
      ? `<rect x="104" y="112" width="22" height="16" rx="3" fill="#fff" opacity=".9"/><path d="M108 118 h14 M108 123 h9" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>`
      : `<circle cx="28" cy="40" r="4" fill="#fff" opacity=".7"/><circle cx="20" cy="56" r="2.5" fill="#fff" opacity=".6"/>`;
    return `<svg viewBox="0 -8 150 158" aria-hidden="true">
      ${top}
      <path d="M75 16 C114 16 136 44 136 80 C136 118 110 142 75 142 C38 142 14 118 14 80 C14 44 36 16 75 16Z" fill="#fff"/>
      <path d="M75 16 C114 16 136 44 136 80 C136 118 110 142 75 142 C38 142 14 118 14 80 C14 44 36 16 75 16Z" fill="${color}" opacity=".10"/>
      ${eyes}
      <ellipse cx="44" cy="94" rx="9" ry="5.5" fill="${color}" opacity=".35"/>
      <ellipse cx="106" cy="94" rx="9" ry="5.5" fill="${color}" opacity=".35"/>
      ${mouth}
      ${deco}
    </svg>`;
  }

  /* ---------- 결과 ---------- */
  function setTab(k) {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.k === k));
    if (current) $("rTab").textContent = TYPES[current.type][k];
  }

  function matchCard(t) {
    const g = GROUPS[groupOf(t)];
    const b = document.createElement("button");
    b.className = "mcard";
    b.style.setProperty("--mc", g.color);
    b.innerHTML = `<span class="e">${TYPES[t].emoji}</span><span><b>${t}</b><small>${TYPES[t].nick}</small></span>`;
    b.addEventListener("click", () => openType(t));
    return b;
  }

  function renderDeepCta(pct, opt) {
    const box = $("deepCta");
    if (!pct || opt.deep || !opt.mine) { box.hidden = true; return; }
    const close = ["EI", "SN", "TF", "JP"].filter((a) => Math.abs(pct[a] - 50) <= 12);
    $("deepWhy").innerHTML = close.length
      ? close.map((a) => `<li><b>${AXES[a].title}</b> ${AXES[a].left} ${pct[a]}% : ${AXES[a].right} ${100 - pct[a]}%, 거의 반반이에요</li>`).join("")
      : `<li>네 성향 모두 뚜렷하게 나왔어요. 심층검사로 한 번 더 확인해 볼 수 있어요.</li>`;
    box.hidden = false;
  }

  function showResult(type, pct, opt) {
    opt = opt || {};
    const d = TYPES[type];
    if (!d) return;
    const gk = groupOf(type);
    const g = GROUPS[gk];
    current = { type, pct, deep: !!opt.deep };
    document.documentElement.style.setProperty("--g", g.color);
    document.documentElement.style.setProperty("--gs", g.soft);

    $("rGroup").textContent = g.name + " 그룹 · " + gk + (opt.deep ? " · 심층 96문항" : "");
    renderDeepCta(pct, opt);
    $("rChar").innerHTML = charSVG(type, g.color) + `<span class="badge">${d.emoji}</span>`;
    $("rType").textContent = type;
    $("rNick").textContent = d.nick;
    $("rLine").textContent = d.line;

    // 성향 그래프
    const axesCard = $("rAxes").closest(".card");
    if (pct) {
      axesCard.hidden = false;
      const box = $("rAxes");
      box.innerHTML = "";
      const border = [];
      for (const a of ["EI", "SN", "TF", "JP"]) {
        const ax = AXES[a];
        const L = pct[a], R = 100 - L;
        const leftWin = L > 50;
        if (Math.abs(L - 50) <= 5) border.push(`${ax.lName}(${ax.left})·${ax.rName}(${ax.right})`);
        const row = document.createElement("div");
        row.className = "axis";
        row.innerHTML = `
          <div class="axis-h">
            <span class="side ${leftWin ? "win" : ""}"><b>${L}%</b> ${ax.left} ${ax.lName}</span>
            <span class="t">${ax.title}</span>
            <span class="side ${!leftWin ? "win" : ""}">${ax.rName} ${ax.right} <b>${R}%</b></span>
          </div>
          <div class="track"><div class="fill ${leftWin ? "l" : "r"}"></div><span class="mid"></span></div>`;
        box.appendChild(row);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          row.querySelector(".fill").style.width = Math.max(leftWin ? L : R, 4) + "%";
        }));
      }
      $("rBorder").textContent = border.length
        ? `${border.join(", ")} 성향은 거의 반반이에요. 상황에 따라 양쪽 모습이 다 나올 수 있어요.`
        : "";
    } else {
      axesCard.hidden = true;
    }

    $("rDesc").textContent = d.desc;
    $("rSays").innerHTML = d.says.map((s) => `<span class="bubble">“${s}”</span>`).join("");
    $("rStr").innerHTML = d.strengths.map((s) => `<li>${s}</li>`).join("");
    $("rGrow").innerHTML = d.growth.map((s) => `<li>${s}</li>`).join("");
    $("rJobs").innerHTML = d.jobs.map((s) => `<li>${s}</li>`).join("");
    setTab("love");

    const best = $("rBest"), hard = $("rHard");
    best.innerHTML = "";
    hard.innerHTML = "";
    BEST[type].forEach((t) => best.appendChild(matchCard(t)));
    hardOf(type).forEach((t) => hard.appendChild(matchCard(t)));

    $("sqType").textContent = type;
    $("sqGo").href = "square.html?t=" + type;
    $("saveImgBtn").hidden = !pct;
    $("retryBtn").textContent = pct ? "다시 검사하기" : "나도 검사하기";
    $("tqText").textContent = todayTopic();
    $("pvType").textContent = type;
    $("pvMore").href = "square.html?t=" + type;
    applyGate();
    loadPreview(type);
    show("result");
  }

  function openType(t) {
    showResult(t, null);
    history.replaceState(null, "", "?r=" + t);
  }

  /* ---------- 16유형 ---------- */
  function buildTypes() {
    const grid = $("typesGrid");
    grid.innerHTML = "";
    for (const gk of ["NT", "NF", "SJ", "SP"]) {
      const g = GROUPS[gk];
      const h = document.createElement("p");
      h.className = "tgroup";
      h.style.setProperty("--mc", g.color);
      h.textContent = g.name + " · " + gk;
      grid.appendChild(h);
      Object.keys(TYPES).filter((t) => groupOf(t) === gk).forEach((t) => {
        const b = document.createElement("button");
        b.className = "tcard";
        b.style.setProperty("--mc", g.color);
        b.innerHTML = `<span class="e">${TYPES[t].emoji}</span><b>${t}</b><span>${TYPES[t].nick}</span>`;
        b.addEventListener("click", () => openType(t));
        grid.appendChild(b);
      });
    }
  }

  /* ---------- 공유 이미지 ---------- */
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function makeImage() {
    const { type, pct } = current;
    const d = TYPES[type];
    const g = GROUPS[groupOf(type)];
    const F = '"Pretendard Variable", Pretendard, sans-serif';
    try { await document.fonts.load(`800 40px "Pretendard Variable"`); } catch (e) {}

    const c = document.createElement("canvas");
    c.width = 1080; c.height = 1350;
    const ctx = c.getContext("2d");
    ctx.fillStyle = g.color;
    ctx.fillRect(0, 0, 1080, 1350);
    ctx.fillStyle = "rgba(255,255,255,.1)";
    ctx.beginPath(); ctx.arc(960, 120, 260, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(80, 560, 180, 0, Math.PI * 2); ctx.fill();

    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.font = `700 36px ${F}`;
    ctx.fillText("나의 성격 유형은", 540, 150);
    ctx.font = `90px sans-serif`;
    ctx.fillText(d.emoji, 540, 270);
    ctx.fillStyle = "#fff";
    ctx.font = `900 190px ${F}`;
    ctx.fillText(type, 540, 450);
    ctx.font = `800 64px ${F}`;
    ctx.fillText(d.nick, 540, 545);
    ctx.font = `500 34px ${F}`;
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.fillText(d.line, 540, 605);

    ctx.fillStyle = "#fff";
    roundRect(ctx, 80, 670, 920, 560, 48);
    ctx.fill();

    let y = 750;
    for (const a of ["EI", "SN", "TF", "JP"]) {
      const ax = AXES[a];
      const L = pct[a], R = 100 - L, lw = L > 50;
      ctx.font = `800 34px ${F}`;
      ctx.textAlign = "left";
      ctx.fillStyle = lw ? "#1C1A27" : "#A8A4B3";
      ctx.fillText(`${ax.left} ${ax.lName} ${L}%`, 140, y);
      ctx.textAlign = "right";
      ctx.fillStyle = !lw ? "#1C1A27" : "#A8A4B3";
      ctx.fillText(`${R}% ${ax.rName} ${ax.right}`, 940, y);
      ctx.fillStyle = "#F2EFEA";
      roundRect(ctx, 140, y + 22, 800, 24, 12); ctx.fill();
      ctx.fillStyle = g.color;
      const w = Math.max(800 * (lw ? L : R) / 100, 24);
      roundRect(ctx, lw ? 140 : 940 - w, y + 22, w, 24, 12); ctx.fill();
      y += 105;
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#4B4858";
    ctx.font = `600 30px ${F}`;
    ctx.fillText("강점 · " + d.strengths.slice(0, 3).join(" · "), 540, 1180);

    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.font = `700 32px ${F}`;
    ctx.fillText("omnicanvas.kr/mbti_all", 540, 1290);
    return c;
  }

  async function saveImage() {
    if (!current || !current.pct) return;
    const c = await makeImage();
    c.toBlob(async (blob) => {
      const name = `my-type-${current.type}.png`;
      const file = new File([blob], name, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && /Mobi|Android|iPhone/i.test(navigator.userAgent)) {
        try { await navigator.share({ files: [file], title: "나의 성격 유형" }); return; } catch (e) { if (e.name === "AbortError") return; }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast("결과 이미지를 저장했어요");
    }, "image/png");
  }

  function shareLink() {
    if (!current || !window.MBTI_SHARE) return;
    const d = TYPES[current.type];
    const p = "?s=2" + (current.pct ? "&p=" + ["EI", "SN", "TF", "JP"].map((k) => current.pct[k]).join("-") : "");
    window.MBTI_SHARE.open({
      title: `나는 ${current.type} ${d.nick}!`,
      desc: `${d.line} · 너는 어떤 유형이야?`,
      text: `나는 ${current.type} ${d.nick}! 너는 어떤 유형이야? 👉`,
      url: window.MBTI_SHARE.BASE + "t/" + current.type + ".html" + p,
      image: window.MBTI_SHARE.BASE + "img/card/" + current.type + ".jpg",
      btn: "결과 보기",
      hint: "내 결과를 친구에게 보내고, 친구 유형도 물어보세요.",
    });
  }

  /* ---------- 로그인 유도(상세 결과 잠금) ---------- */
  function gateUser() {
    const g = window.MBTI_GATE;
    if (!g) return undefined;
    if (g.demo || g.offline) return { demo: true };
    return g.user;
  }

  function applyGate() {
    if (!current) return;
    const u = gateUser();
    const locked = !u;
    $("gate").hidden = !locked;
    $("details").classList.toggle("locked", locked);
    $("details").setAttribute("aria-hidden", locked);
    $("saveImgBtn").hidden = locked || !current.pct;
    if (!locked && current.pct && window.MBTI_GATE && window.MBTI_GATE.saveResult) {
      window.MBTI_GATE.saveResult(current.type, current.pct);
    }
  }

  let pvFor = null;
  async function loadPreview(type) {
    const g = window.MBTI_GATE;
    if (!g || g.demo || pvFor === type) return;
    pvFor = type;
    const box = $("pvList");
    try {
      const posts = await g.latestPosts(type, 3);
      if (pvFor !== type) return;
      box.innerHTML = "";
      if (!posts.length) {
        box.innerHTML = `<p class="pv-empty">아직 ${type} 글이 없어요. 첫 글의 주인공이 되어 보세요!</p>`;
      }
      posts.forEach((p) => {
        const a = document.createElement("a");
        a.className = "pv";
        a.href = "square.html?t=" + type;
        const head = document.createElement("div");
        head.className = "pv-h";
        const e = document.createElement("span");
        e.className = "pv-e";
        e.innerHTML = TYPES[p.type] ? faceSVG(p.type) : "";
        const n = document.createElement("b");
        n.textContent = p.nick;
        const l = document.createElement("span");
        l.className = "pv-l";
        l.textContent = "♡ " + (p.likeCount || 0) + " · 💬 " + (p.commentCount || 0);
        head.append(e, n, l);
        const t = document.createElement("p");
        t.className = "pv-t";
        t.textContent = p.text;
        a.append(head, t);
        box.appendChild(a);
      });
      $("sqPreview").hidden = false;
    } catch (e) {
      console.warn(e);
      pvFor = null;
    }
  }

  window.addEventListener("mbti-auth", () => {
    if (!current) return;
    applyGate();
    loadPreview(current.type);
  });

  document.querySelectorAll("[data-login]").forEach((b) => {
    const kind = b.dataset.login;
    if (kind !== "google" && !window.SOCIAL_AUTH_URL) b.hidden = true;
    b.addEventListener("click", () => {
      const g = window.MBTI_GATE;
      if (!g) return;
      if (kind === "google") g.loginGoogle(); else g.loginSocial(kind);
    });
  });

  // 오늘의 수다 주제 답글
  try { const d = sessionStorage.getItem("tq_draft"); if (d) $("tqIn").value = d; } catch (e) {}
  $("tqIn").addEventListener("input", () => { try { sessionStorage.setItem("tq_draft", $("tqIn").value); } catch (e) {} });
  $("tqSend").addEventListener("click", () => {
    const text = $("tqIn").value.trim();
    if (!text) { $("tqIn").focus(); return; }
    if (!gateUser()) {
      toast("무료 로그인 후 광장에 올릴 수 있어요");
      $("gate").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const topic = todayTopic();
    sessionStorage.setItem("sq_draft", `[오늘의 주제] ${topic}\n${text}`);
    sessionStorage.removeItem("tq_draft");
    location.href = "square.html?t=" + current.type;
  });

  /* ---------- 연결 ---------- */
  buildScale();
  buildTypes();

  $("startBtn").addEventListener("click", () => start(false));
  $("resumeBtn").addEventListener("click", () => start(true));
  $("backBtn").addEventListener("click", () => { if (idx > minIdx) { idx--; save(); render(); } });
  $("retryBtn").addEventListener("click", () => start(false));
  $("deepBtn").addEventListener("click", startDeep);
  $("saveImgBtn").addEventListener("click", saveImage);
  $("shareBtn").addEventListener("click", shareLink);
  $("inviteBtn").addEventListener("click", () => window.MBTI_SHARE && window.MBTI_SHARE.open({
    title: "나는 어떤 사람일까? MBTI 성격 유형 검사",
    desc: "48문항 · 7분 · 무료. 결과 보고 같은 유형끼리 수다까지",
    text: "MBTI 검사 같이 해 보자! 너는 어떤 유형일까?",
    url: window.MBTI_SHARE.BASE + "?s=2",
    image: window.MBTI_SHARE.BASE + "img/card/default.jpg",
    btn: "검사하러 가기",
  }));
  $("allTypesBtn").addEventListener("click", () => show("types"));

  // 앱 화면 요소: 시작 화면 캐릭터, 하단 탭
  $("introChars").innerHTML = [["INTJ", "NT"], ["ENFP", "NF"], ["ISFJ", "SJ"], ["ESTP", "SP"]]
    .map(([t, g]) => `<div class="ichar" style="--c:${GROUPS[g].color}">${charSVG(t, GROUPS[g].color)}</div>`).join("");
  $("tabTypes").addEventListener("click", (e) => { e.preventDefault(); show("types"); window.scrollTo(0, 0); });
  $("tabShare").addEventListener("click", () => current && $("result").classList.contains("active") ? shareLink() : $("inviteBtn").click());
  if (location.hash === "#types") show("types");

  // 검사 중 나가기: 답은 저장돼 '이어서 하기'로 돌아올 수 있음
  function toIntro() {
    const n = answers.filter((x) => x !== null).length;
    $("resumeBtn").hidden = n === 0;
    if (n) $("resumeBtn").textContent = `이어서 하기 (${idx + 1}번부터)`;
    show("intro");
    window.scrollTo(0, 0);
  }
  function quit() {
    if (history.state && history.state.quiz) history.back();
    else toIntro();
  }
  $("quitBtn").addEventListener("click", quit);
  $("quitBtn2").addEventListener("click", quit);
  window.addEventListener("popstate", () => { if ($("quiz").classList.contains("active")) toIntro(); });
  $("allTypesBtn2").addEventListener("click", () => show("types"));
  $("typesBack").addEventListener("click", () => {
    history.replaceState(null, "", location.pathname);
    show("intro");
  });
  document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => setTab(t.dataset.k)));

  document.addEventListener("keydown", (e) => {
    if (!$("quiz").classList.contains("active")) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 7) pick(n - 4);
    if (e.key === "Backspace" || e.key === "ArrowLeft") $("backBtn").click();
  });

  // 링크로 들어온 결과, 또는 이어하기
  const qs = new URLSearchParams(location.search);
  const r = (qs.get("r") || "").toUpperCase();
  if (TYPES[r]) {
    const p = (qs.get("p") || "").split("-").map(Number);
    const ok = p.length === 4 && p.every((x) => x >= 0 && x <= 100);
    const pct = ok ? { EI: p[0], SN: p[1], TF: p[2], JP: p[3] } : null;
    let mine = false;
    try { mine = !!pct && localStorage.getItem("mbti_all_last") === r && JSON.stringify(JSON.parse(localStorage.getItem("mbti_all_last_p"))) === JSON.stringify(pct); } catch (e) {}
    showResult(r, pct, { deep: qs.get("d") === "1", mine });
    if (!mine) $("retryBtn").textContent = "나도 검사하기";
  } else {
    const s = load();
    const okLen = s && Array.isArray(s.answers) && (s.deep ? s.answers.length === ALL.length : s.answers.length === N);
    if (okLen && s.answers.some((x) => x !== null)) {
      answers = s.answers;
      if (s.deep) { QS = ALL; deep = true; minIdx = s.minIdx || 0; }
      idx = Math.min(s.idx || 0, QS.length - 1);
      $("resumeBtn").hidden = false;
      $("resumeBtn").textContent = `이어서 하기 (${idx + 1}번부터)`;
    }
  }
})();

/* 앱 설치(PWA) */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
(() => {
  const btn = document.getElementById("installBtn");
  if (!btn) return;
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (standalone) return;
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  let deferred = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  if (ios) btn.hidden = false;
  btn.addEventListener("click", async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      btn.hidden = true;
    } else if (ios) {
      alert("Safari 아래쪽 공유 버튼(□↑)을 누르고 '홈 화면에 추가'를 고르세요.");
    }
  });
})();
