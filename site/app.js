(() => {
  const LIGHTS = ["red", "yellow", "green"];
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const state = { meta: null, page: { red: 0, yellow: 0, green: 0 }, search: null, all: null };

  const ago = (iso) => {
    const d = (Date.now() - new Date(iso).getTime()) / 1000;
    if (d < 3600) return `${Math.max(1, Math.round(d / 60))}분 전`;
    if (d < 86400) return `${Math.round(d / 3600)}시간 전`;
    if (d < 86400 * 7) return `${Math.round(d / 86400)}일 전`;
    return new Date(iso).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" });
  };
  const dur = (s) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "");
  const kst = (iso) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) + " (KST)";

  function card(it) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `card ${it.light}`;
    el.innerHTML = `<div class="thumb"><img loading="lazy" src="${esc(it.thumb)}" alt=""><span class="play" aria-hidden="true">▶</span>${it.duration ? `<span class="dur">${dur(it.duration)}</span>` : ""}</div>
      <div class="cb"><h3>${esc(it.title)}</h3><div class="meta">${esc(it.channel)} · ${ago(it.published)}</div>
      <p class="reason">${esc(it.reason)}</p>
      <ul>${(it.points || []).map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
      <div class="tags">${(it.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
      ${it.lowConfidence ? '<span class="low">제목·설명 기반 · 신뢰도 낮음</span>' : it.partial ? '<span class="low">영상 앞부분 기반 요약</span>' : ""}</div>`;
    el.addEventListener("click", () => openPlayer(it));
    return el;
  }

  function openPlayer(it) {
    const dlg = $("#player");
    $("#pl-title").textContent = it.title;
    $("#pl-iframe").src = `https://www.youtube-nocookie.com/embed/${it.id}?autoplay=1&rel=0`;
    const label = { red: "건너뛰어도 됨", yellow: "요약으로 충분", green: "볼 만함" }[it.light];
    $("#pl-body").innerHTML = `<p><i class="dot ${it.light}"></i> <b>${label}</b> · ${esc(it.reason)}</p>
      <ul>${(it.points || []).map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
      <div class="links"><a href="https://www.youtube.com/watch?v=${it.id}" target="_blank" rel="noopener">YouTube에서 보기 ↗</a><a href="/v/${it.id}">요약 페이지</a></div>`;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  }
  function closePlayer() {
    $("#pl-iframe").src = "about:blank";
    $("#player").close?.();
  }
  $("#pl-close").addEventListener("click", closePlayer);
  $("#player").addEventListener("click", (e) => { if (e.target.id === "player") closePlayer(); });
  $("#player").addEventListener("close", () => { $("#pl-iframe").src = "about:blank"; });

  async function loadChunk(light) {
    const n = state.page[light];
    const col = $(`#col-${light}`);
    const more = $(".more", col);
    if (n >= (state.meta.chunks[light] || 0)) { more.hidden = true; return; }
    more.disabled = true;
    try {
      const arr = await fetch(`/data/${light}-${n}.json`, { cache: "no-cache" }).then((r) => r.json());
      const list = $(".list", col);
      if (!arr.length && n === 0) list.innerHTML = '<p class="empty">아직 이 색으로 판정된 영상이 없어요.</p>';
      arr.forEach((it) => list.appendChild(card(it)));
      state.page[light] = n + 1;
      more.hidden = state.page[light] >= state.meta.chunks[light];
    } finally { more.disabled = false; }
  }

  function renderSearch(q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = state.all.filter((it) => {
      const hay = `${it.title} ${it.channel} ${(it.tags || []).join(" ")} ${it.reason} ${(it.points || []).join(" ")}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    LIGHTS.forEach((L) => {
      const col = $(`#col-${L}`);
      const list = $(".list", col);
      list.innerHTML = "";
      const arr = hit.filter((it) => it.light === L);
      arr.slice(0, 120).forEach((it) => list.appendChild(card(it)));
      if (!arr.length) list.innerHTML = '<p class="empty">검색 결과가 없어요.</p>';
      $(".more", col).hidden = true;
      $(`#t-${L}`).textContent = arr.length;
    });
    const info = $("#search-info");
    info.hidden = false;
    info.innerHTML = `‘${esc(q)}’ 검색 결과 ${hit.length}개 · <a href="#" id="clear">전체 보기</a>`;
    $("#clear").addEventListener("click", (e) => { e.preventDefault(); resetBoard(); });
  }

  async function doSearch(q) {
    q = q.trim();
    if (!q) return resetBoard();
    if (!state.all) state.all = await fetch("/data/search.json", { cache: "no-cache" }).then((r) => r.json());
    document.querySelectorAll("#chips button").forEach((b) => b.classList.toggle("on", b.textContent === q));
    renderSearch(q);
  }

  function resetBoard() {
    $("#q").value = "";
    $("#search-info").hidden = true;
    document.querySelectorAll("#chips button").forEach((b) => b.classList.remove("on"));
    LIGHTS.forEach((L) => { state.page[L] = 0; $(`#col-${L} .list`).innerHTML = ""; $(`#t-${L}`).textContent = state.meta.counts[L]; loadChunk(L); });
  }

  // 모바일 탭 ↔ 가로 스와이프
  const board = $("#board");
  function goTo(light) {
    const col = $(`#col-${light}`);
    if (getComputedStyle($(".tabs")).display !== "none") board.scrollTo({ left: col.offsetLeft - board.offsetLeft - 14, behavior: "smooth" });
    else col.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  document.querySelectorAll("[data-tab],[data-go]").forEach((b) => b.addEventListener("click", () => goTo(b.dataset.tab || b.dataset.go)));
  function markTab() {
    const i = Math.round(board.scrollLeft / Math.max(1, board.clientWidth - 18));
    document.querySelectorAll(".tabs button").forEach((b, j) => b.classList.toggle("on", j === Math.min(2, i)));
  }
  board.addEventListener("scroll", () => requestAnimationFrame(markTab), { passive: true });

  $("#search").addEventListener("submit", (e) => { e.preventDefault(); doSearch($("#q").value); });
  (window.__CHIPS || []).forEach((c) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = c;
    b.addEventListener("click", () => { $("#q").value = c; doSearch(c); });
    $("#chips").appendChild(b);
  });
  document.querySelectorAll(".more").forEach((b) => b.addEventListener("click", () => loadChunk(b.closest(".col").dataset.light)));

  fetch("/data/meta.json", { cache: "no-cache" }).then((r) => r.json()).then((meta) => {
    state.meta = meta;
    if (meta.updatedAt) $("#updated").textContent = kst(meta.updatedAt);
    LIGHTS.forEach((L) => { $(`#c-${L}`).textContent = meta.counts[L]; $(`#t-${L}`).textContent = meta.counts[L]; loadChunk(L); });
    const q = new URLSearchParams(location.search).get("q");
    if (q) { $("#q").value = q; doSearch(q); }
    markTab();
    if (matchMedia("(max-width:820px)").matches) setTimeout(() => goTo("green"), 50);
  });

  // 방문자 카운터 (테스트 방문 제외)
  (() => {
    const host = new URL(window.__HOST).hostname;
    const test = navigator.webdriver || /headless|bot|crawler|spider|lighthouse/i.test(navigator.userAgent) || location.hostname !== host;
    const KEY = `${window.__NS}-visit-day`;
    const today = new Date().toLocaleDateString("en-CA");
    const last = localStorage.getItem(KEY);
    const path = last === today || test ? "get" : "hit";
    fetch(`https://abacus.jasoncameron.dev/${path}/${window.__NS}/visits`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (d && typeof d.value === "number") $("#visits").textContent = `👁 ${d.value.toLocaleString("ko-KR")}`;
      if (last !== today && !test) localStorage.setItem(KEY, today);
    }).catch(() => {});
  })();
})();
