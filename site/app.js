(() => {
  const LIGHTS = ["green", "yellow", "red"];
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const LABEL = { green: "볼 만함", yellow: "요약으로 충분", red: "건너뛰어도 됨" };

  // 상단 날짜(항상 오늘, KST)
  const today = $("#today");
  if (today) today.textContent = new Date().toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric", weekday: "long" });

  // 장기렌트 광고: 모집 요일이 맞는 것 하나만 보임(KST)
  const kstDay = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" })).getDay();
  $$(".ad-slot").forEach((slot) => {
    const ok = $$(".ad", slot).filter((a) => !a.dataset.days || a.dataset.days.split(",").includes(String(kstDay)));
    slot.classList.add("js");
    if (!ok.length) return;
    const key = slot.dataset.pick || "";
    ok[[...key].reduce((n, c) => n + c.charCodeAt(0), 0) % ok.length].classList.add("show");
  });

  // 홈: 더 보기 + 모바일 탭
  const board = $("#board");
  if (board) {
    const state = { meta: null, page: { green: 1, yellow: 1, red: 1 } };
    const row = (x) => `<li class="hl ${x.l}"><i class="dot ${x.l}" title="${LABEL[x.l]}"></i><div><a href="${esc(x.u)}">${esc(x.h)}</a><span class="meta">${esc(x.s)} · ${esc(x.t)}</span></div></li>`;
    async function more(light) {
      const col = $(`#col-${light}`), btn = $(".more", col), n = state.page[light];
      if (!state.meta || n >= (state.meta.chunks[light] || 0)) { btn.hidden = true; return; }
      btn.disabled = true;
      try {
        const arr = await fetch(`/data/${light}-${n}.json`, { cache: "no-cache" }).then((r) => r.json());
        $(".list", col).insertAdjacentHTML("beforeend", arr.map(row).join(""));
        state.page[light] = n + 1;
        btn.hidden = state.page[light] >= state.meta.chunks[light];
      } finally { btn.disabled = false; }
    }
    $$(".more").forEach((b) => b.addEventListener("click", () => more(b.closest(".col").dataset.light)));
    fetch("/data/meta.json", { cache: "no-cache" }).then((r) => r.json()).then((m) => { state.meta = m; });

    const tabsOn = () => getComputedStyle($(".tabs")).display !== "none";
    function goTo(light) {
      const col = $(`#col-${light}`);
      if (tabsOn()) board.scrollTo({ left: col.offsetLeft - board.offsetLeft, behavior: "smooth" });
      else col.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    $$("[data-tab]").forEach((b) => b.addEventListener("click", () => goTo(b.dataset.tab)));
    $$("[data-go]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); goTo(a.dataset.go); }));
    const mark = () => {
      const i = Math.round(board.scrollLeft / Math.max(1, board.clientWidth));
      $$(".tabs button").forEach((b, j) => b.classList.toggle("on", j === Math.min(2, i)));
    };
    board.addEventListener("scroll", () => requestAnimationFrame(mark), { passive: true });
    mark();
  }

  // 방문자 카운터 (테스트 방문 제외)
  (() => {
    const el = $("#visits");
    if (!el) return;
    const host = new URL(window.__HOST).hostname;
    const test = navigator.webdriver || /headless|bot|crawler|spider|lighthouse/i.test(navigator.userAgent) || location.hostname !== host;
    const KEY = `${window.__NS}-visit-day`;
    const day = new Date().toLocaleDateString("en-CA");
    const last = localStorage.getItem(KEY);
    const path = last === day || test ? "get" : "hit";
    fetch(`https://abacus.jasoncameron.dev/${path}/${window.__NS}/visits`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (d && typeof d.value === "number") el.textContent = `👁 ${d.value.toLocaleString("ko-KR")}`;
      if (last !== day && !test) localStorage.setItem(KEY, day);
    }).catch(() => {});
  })();
})();
