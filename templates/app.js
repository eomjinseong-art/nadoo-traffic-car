(() => {
  const LIGHTS = ["green", "yellow", "red"];
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const state = { meta: null, page: { red: 0, yellow: 0, green: 0 } };

  const ago = (iso) => {
    const d = (Date.now() - new Date(iso).getTime()) / 1000;
    if (d < 3600) return `${Math.max(1, Math.round(d / 60))}분 전`;
    if (d < 86400) return `${Math.round(d / 3600)}시간 전`;
    if (d < 86400 * 7) return `${Math.round(d / 86400)}일 전`;
    return new Date(iso).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" });
  };
  const dur = (s) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "");

  function card(it) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `card ${it.light}`;
    const meta = [esc(it.channel), ago(it.published), dur(it.duration)].filter(Boolean).join(" · ");
    el.innerHTML = `<div class="cb"><h3>${esc(it.title)}</h3><div class="meta">${meta}</div>
      <p class="reason">${esc(it.reason)}</p>
      <ul>${(it.points || []).map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>`;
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
  document.querySelectorAll(".more").forEach((b) => b.addEventListener("click", () => loadChunk(b.closest(".col").dataset.light)));

  fetch("/data/meta.json", { cache: "no-cache" }).then((r) => r.json()).then((meta) => {
    state.meta = meta;
    LIGHTS.forEach((L) => { $(`#t-${L}`).textContent = meta.counts[L]; loadChunk(L); });
    markTab();
  });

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
