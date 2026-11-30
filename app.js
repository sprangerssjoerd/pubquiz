const STORAGE_KEY = "pubquiz-xmas-v1";
const COUNT = QUIZ.clips.length;
const $ = (sel, root = document) => root.querySelector(sel);

const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v == null) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(kid));
  }
  return el;
};

const readStore = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { return {}; }
};
const writeStore = (data) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); return true; } catch { return false; }
};

const clip = (n) => ({ ...QUIZ.clips[n - 1], ...(readStore()[n] || {}) });
const patchClip = (n, patch) => {
  const store = readStore();
  store[n] = { ...(store[n] || {}), ...patch };
  writeStore(store);
};

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const parseTime = (v) => {
  const text = String(v).trim();
  if (text.includes(":")) {
    const [m, s] = text.split(":");
    return Math.max(0, (Number(m) || 0) * 60 + (Number(s) || 0));
  }
  return Math.max(0, Number(text) || 0);
};
const parseVideoId = (v) => {
  const m = String(v).match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || String(v).trim().match(/^([\w-]{11})$/);
  return m ? m[1] : null;
};

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const SLIDES = [
  { type: "title" },
  ...range(COUNT).map((n) => ({ type: "clip", n })),
  { type: "divider" },
  ...range(COUNT).map((n) => ({ type: "answer", n })),
  { type: "summary" },
];

const deck = $("#deck");
const root = $("#slide-root");
const state = { index: 0, ready: false, player: null, editing: null };

const statusEl = $("#status");
let statusTimer = 0;
const say = (text) => {
  statusEl.textContent = text;
  statusEl.hidden = false;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (statusEl.hidden = true), 3500);
};

const genderLabel = (g) => t(`gender.${g}`);

const ICONS = {
  man: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="14" r="6"/><path d="M14.4 9.6L21 3M15 3h6v6"/></svg>',
  woman: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="6"/><path d="M12 15v7M8.5 19h7"/></svg>',
};

const icon = (name) => {
  const el = h("span", { class: "symbol", "aria-hidden": "true" });
  el.innerHTML = ICONS[name];
  return el;
};

const ornament = () => h("div", { class: "ornament", "aria-hidden": "true" }, h("i"));

const buildLights = () => {
  const colors = ["#fff1c9", "#f3d58c", "#fff1c9", "#e4bc66", "#fff1c9", "#c9374c"];
  const swags = 5;
  const span = 100 / swags;
  const y = (x) => 0.5 + 1.9 * Math.sin(Math.PI * ((x % span) / span));
  const points = Array.from({ length: 201 }, (_, i) => `${(i / 200) * 100},${y((i / 200) * 100).toFixed(2)}`);
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 100 4");
  svg.setAttribute("preserveAspectRatio", "none");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", `M${points.join(" L")}`);
  svg.append(path);
  const bulbs = Array.from({ length: swags * 5 }, (_, i) => {
    const x = (Math.floor(i / 5) + ((i % 5) + 0.5) / 5) * span;
    return h("i", { class: "bulb", style: `left:${x}%;top:${y(x) + 0.35}cqw;--c:${colors[i % colors.length]};--i:${i}` });
  });
  $("#lights").append(svg, ...bulbs);
};

const photoEls = (c) =>
  h("div", { class: `photos${c.photos.length > 1 ? " two" : ""}` },
    c.photos.map((p) => h("img", { class: "photo", src: p.src, alt: c.artist, style: `object-position:${p.pos}` })));

const playRow = (n, replay) =>
  [
    h("button", { class: "pill", type: "button", onclick: () => playClip(n) }, replay ? t("clip.replay") : t("clip.play")),
    h("button", { class: "pill ghost", type: "button", onclick: stopClip }, t("clip.stop")),
  ];

const renderTitle = () =>
  h("section", { class: "slide title-slide" },
    h("p", { class: "eyebrow" }, t("title.sub", { count: COUNT })),
    h("h1", {},
      h("span", { class: "man" }, t("title.heading.man")), " ",
      h("span", { class: "or" }, t("title.heading.or")), " ",
      h("span", { class: "woman" }, t("title.heading.woman"))),
    ornament(),
    h("button", { class: "pill", type: "button", onclick: () => go(state.index + 1) }, t("title.start")));

const renderClip = (n) =>
  h("section", { class: "slide" },
    h("div", { class: "clip-head" }, h("h2", {}, t("clip.heading", { n })), h("p", {}, t("clip.question"))),
    h("div", { class: "choices" },
      h("div", { class: "card man" }, icon("man"), h("div", { class: "label" }, t("gender.man"))),
      h("div", { class: "or" }, t("clip.or")),
      h("div", { class: "card woman" }, icon("woman"), h("div", { class: "label" }, t("gender.woman")))),
    h("div", { class: "listen" }, h("div", { class: "video-slot", "data-cover": "true" }), playRow(n, false)));

const renderDivider = () =>
  h("section", { class: "slide divider" },
    h("h2", {}, t("divider.heading")),
    ornament(),
    h("p", {}, t("divider.sub")));

const renderAnswer = (n) => {
  const c = clip(n);
  return h("section", { class: "slide answer" },
    h("div", { class: `answer-card ${c.gender}` },
      h("div", { class: "num" }, t("answer.clip", { n })),
      photoEls(c),
      h("div", { class: "label" }, genderLabel(c.gender))),
    h("div", { class: "answer-main" },
      h("h2", {}, c.title),
      h("p", { class: "artist" }, c.artist),
      h("div", { class: "clip-used" },
        h("div", { class: "video-slot" }),
        h("div", { class: "meta" },
          h("span", {}, t("answer.used", { from: fmt(c.start), to: fmt(c.start + c.len) })),
          h("button", { class: "pill green", type: "button", onclick: () => playClip(n) }, t("clip.replay")),
          h("button", { class: "pill ghost", type: "button", onclick: () => keepPlaying(n) }, t("clip.keep"))))));
};

const renderSummary = () =>
  h("section", { class: "slide summary" },
    h("h2", {}, t("summary.heading")),
    h("ol", {}, range(COUNT).map((n) => {
      const c = clip(n);
      return h("li", {},
        h("span", { class: "n" }, n),
        h("span", { class: "t" }, h("b", {}, c.title), h("span", {}, c.artist)),
        h("span", { class: `chip ${c.gender}` }, genderLabel(c.gender)));
    })));

const renderers = {
  title: renderTitle,
  clip: (s) => renderClip(s.n),
  divider: renderDivider,
  answer: (s) => renderAnswer(s.n),
  summary: renderSummary,
};

const ytwrap = $("#ytwrap");
const cover = $("#cover");

const placePlayer = () => {
  const slot = $(".video-slot", root);
  if (!slot) {
    ytwrap.hidden = true;
    cover.hidden = true;
    return;
  }
  const d = deck.getBoundingClientRect();
  const r = slot.getBoundingClientRect();
  for (const el of [ytwrap, cover]) {
    el.style.left = `${r.left - d.left}px`;
    el.style.top = `${r.top - d.top}px`;
    el.style.width = `${r.width}px`;
    el.style.height = `${r.height}px`;
  }
  ytwrap.hidden = false;
  cover.hidden = slot.dataset.cover !== "true";
};

const currentSlide = () => SLIDES[state.index];

const cueCurrent = () => {
  const s = currentSlide();
  if (!state.ready) return;
  if (s.n) {
    const c = clip(s.n);
    state.player.cueVideoById({ videoId: c.id, startSeconds: c.start });
  } else {
    state.player.stopVideo();
  }
};

const render = () => {
  const s = currentSlide();
  root.replaceChildren(renderers[s.type](s));
  $("#counter").textContent = t("nav.counter", { i: state.index + 1, total: SLIDES.length });
  deck.classList.remove("is-playing");
  placePlayer();
  cueCurrent();
  if (state.editing && s.n) openEditor(s.n);
  history.replaceState(null, "", `#/${state.index + 1}`);
};

const go = (i) => {
  const next = Math.min(SLIDES.length - 1, Math.max(0, i));
  if (next === state.index && root.firstChild) return;
  state.index = next;
  render();
};

const playClip = (n) => {
  if (!state.ready) { state.pending = n; return; }
  const c = clip(n);
  state.player.loadVideoById({ videoId: c.id, startSeconds: c.start, endSeconds: c.start + c.len });
};

const keepPlaying = (n) => {
  if (!state.ready) return;
  const time = state.player.getCurrentTime();
  state.player.loadVideoById({ videoId: clip(n).id, startSeconds: time });
};

const stopClip = () => state.ready && state.player.pauseVideo();

window.onYouTubeIframeAPIReady = () => {
  const s = currentSlide();
  const c = s.n ? clip(s.n) : clip(1);
  state.player = new YT.Player("yt", {
    width: "100%",
    height: "100%",
    videoId: c.id,
    playerVars: { playsinline: 1, rel: 0, modestbranding: 1, origin: location.origin, start: c.start },
    events: {
      onReady: () => {
        state.ready = true;
        if (state.pending) { const n = state.pending; state.pending = null; playClip(n); }
        else cueCurrent();
      },
      onStateChange: (e) => deck.classList.toggle("is-playing", e.data === YT.PlayerState.PLAYING),
      onError: (e) => say(t("player.error", { code: e.data })),
    },
  });
};

const openEditor = (n) => {
  state.editing = n;
  const drawer = $("#drawer");
  const c = clip(n);
  const field = (label, input) => h("label", {}, label, input);
  const save = (patch) => {
    patchClip(n, patch);
    say(t("edit.saved"));
    refreshSlideOnly();
    if ("id" in patch) cueCurrent();
  };

  const select = h("select", {
    onchange: (e) => pickClip(Number(e.target.value)),
  }, range(COUNT).map((i) => h("option", { value: i, selected: i === n }, `${i}. ${clip(i).title}`)));

  const gender = h("select", { onchange: (e) => save({ gender: e.target.value }) },
    ["man", "woman"].map((g) => h("option", { value: g, selected: g === c.gender }, genderLabel(g))));

  const video = h("input", { type: "text", value: `https://www.youtube.com/watch?v=${c.id}` });
  video.addEventListener("change", () => {
    const id = parseVideoId(video.value);
    if (!id) { say(t("edit.badVideo")); return; }
    save({ id });
  });

  const start = h("input", { type: "text", value: fmt(c.start), inputmode: "numeric" });
  start.addEventListener("change", () => { const v = parseTime(start.value); start.value = fmt(v); save({ start: v }); });

  const len = h("input", { type: "number", min: 1, step: 1, value: c.len });
  len.addEventListener("change", () => save({ len: Math.max(1, Number(len.value) || 15) }));

  const artist = h("input", { type: "text", value: c.artist });
  artist.addEventListener("change", () => save({ artist: artist.value.trim() }));
  const title = h("input", { type: "text", value: c.title });
  title.addEventListener("change", () => save({ title: title.value.trim() }));

  const fileInput = h("input", { type: "file", accept: "application/json", hidden: true });
  fileInput.addEventListener("change", async () => {
    try {
      const data = JSON.parse(await fileInput.files[0].text());
      writeStore(data);
      say(t("edit.imported"));
      render();
    } catch { say(t("edit.importFailed")); }
  });

  drawer.replaceChildren(
    h("header", {},
      h("h2", {}, t("edit.heading")),
      h("button", { class: "small", type: "button", onclick: closeEditor }, t("edit.close"))),
    h("form", { onsubmit: (e) => e.preventDefault() },
      field(t("edit.clip"), select),
      field(t("edit.video"), video),
      field(t("edit.start"), start),
      field(t("edit.length"), len),
      field(t("edit.gender"), gender),
      field(t("edit.artist"), artist),
      field(t("edit.song"), title),
      h("div", { class: "row" },
        h("button", { class: "small", type: "button", onclick: () => {
          if (!state.ready) return;
          const v = Math.floor(state.player.getCurrentTime());
          start.value = fmt(v);
          save({ start: v });
        } }, t("edit.now")),
        h("button", { class: "small primary", type: "button", onclick: () => playClip(n) }, t("edit.test"))),
      h("div", { class: "row" },
        h("button", { class: "small", type: "button", onclick: () => {
          const store = readStore(); delete store[n]; writeStore(store); render();
        } }, t("edit.reset")),
        h("button", { class: "small", type: "button", onclick: exportBackup }, t("edit.export")),
        h("button", { class: "small", type: "button", onclick: () => fileInput.click() }, t("edit.import")),
        fileInput),
      h("p", { class: "hint" }, t("edit.hint"))));
  drawer.hidden = false;
};

const pickClip = (n) => {
  const s = currentSlide();
  const same = s.n ? SLIDES.findIndex((x) => x.type === s.type && x.n === n) : -1;
  if (same >= 0) go(same);
  else openEditor(n);
};

const refreshSlideOnly = () => {
  const s = currentSlide();
  root.replaceChildren(renderers[s.type](s));
  placePlayer();
};

const closeEditor = () => {
  state.editing = null;
  $("#drawer").hidden = true;
};

const exportBackup = () => {
  const blob = new Blob([JSON.stringify(readStore(), null, 2)], { type: "application/json" });
  const a = h("a", { href: URL.createObjectURL(blob), download: "pubquiz-backup.json" });
  document.body.append(a);
  a.click();
  a.remove();
};

const buildSnow = () => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = $("#snow");
  const ctx = canvas.getContext("2d");
  let flakes = [];
  const resize = () => {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    flakes = Array.from({ length: Math.round(innerWidth / 24) }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 0.5 + Math.random() * 1.5,
      v: 0.25 + Math.random() * 0.55,
      a: 0.18 + Math.random() * 0.4,
      s: Math.random() * Math.PI * 2,
    }));
  };
  const tick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const f of flakes) {
      f.y += f.v;
      f.s += 0.008;
      f.x += Math.sin(f.s) * 0.25;
      if (f.y > canvas.height + 4) { f.y = -4; f.x = Math.random() * canvas.width; }
      ctx.fillStyle = `rgba(255,248,235,${f.a})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(tick);
  };
  resize();
  addEventListener("resize", resize);
  tick();
};

const startIndex = () => {
  const m = location.hash.match(/^#\/(\d+)$/);
  if (m) return Math.min(SLIDES.length, Math.max(1, Number(m[1]))) - 1;
  const legacy = location.hash.match(/^#(clip|answer)=(\d+)$/);
  if (legacy) {
    const i = SLIDES.findIndex((s) => s.type === legacy[1] && s.n === Number(legacy[2]));
    if (i >= 0) return i;
  }
  return 0;
};

const wire = () => {
  $("#prev").setAttribute("aria-label", t("nav.prev"));
  $("#next").setAttribute("aria-label", t("nav.next"));
  $("#edit").setAttribute("aria-label", t("nav.edit"));
  $("#fs").setAttribute("aria-label", t("nav.fullscreen"));
  $("#prev").addEventListener("click", () => go(state.index - 1));
  $("#next").addEventListener("click", () => go(state.index + 1));
  $("#edit").addEventListener("click", () => {
    if (state.editing) closeEditor();
    else openEditor(currentSlide().n || 1);
  });
  $("#fs").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  });
  addEventListener("keydown", (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    const s = currentSlide();
    if (e.key === "ArrowRight" || e.key === "PageDown") go(state.index + 1);
    else if (e.key === "ArrowLeft" || e.key === "PageUp") go(state.index - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(SLIDES.length - 1);
    else if (e.key === "e" || e.key === "E") $("#edit").click();
    else if (e.key === "f" || e.key === "F") $("#fs").click();
    else if (e.key === "Escape" && state.editing) closeEditor();
    else if (e.code === "Space" && s.n && document.activeElement.tagName !== "BUTTON") { e.preventDefault(); playClip(s.n); }
  });
  addEventListener("hashchange", () => go(startIndex()));
  new ResizeObserver(placePlayer).observe(deck);
};

document.title = t("app.title");
buildLights();
buildSnow();
wire();
state.index = startIndex();
render();
const api = document.createElement("script");
api.src = "https://www.youtube.com/iframe_api";
document.head.append(api);
