/* The portfolio figure, animated like a flipbook.
   Illustrated frames (assets/figure/*.webp, built by _design/build-frames.py)
   are stacked in #figure and only one is visible. Each section holds a pose.
   Moving between poses steps through one or two in-between drawings, about
   11 per second. While a pose is held he blinks and does a small "beat" now
   and then (a glance, a wink, pushing up his glasses). There is no frame
   loop: only a timer per drawing, so an idle page does almost no work. */
(() => {
  const $ = (id) => document.getElementById(id);
  const figure = $("figure");
  if (!figure) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const forceMotion = new URLSearchParams(location.search).get("motion") === "full";
  const reduced = () => motion.matches && !forceMotion;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
  const f = (v) => v.toFixed(1);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const cam = $("cam"), bgGlow = $("bgGlow");

  const STEP = 100; // ms per in-between drawing
  const FRAMES = [
    "rest", "blink", "glance", "laugh",
    "wave-mid", "wave", "wave-tilt", "glasses",
    "think", "think-look",
    "present-mid", "present", "present-look", "point",
    "thumbs", "thumbs-wink",
    "cross-mid", "cross", "heart",
  ];
  // The drawings from rest into each pose. The way back is the same, reversed.
  const INTRO = {
    rest: [],
    wave: ["wave-mid", "wave"],
    think: ["wave-mid", "think"],
    thumbs: ["wave-mid", "thumbs"],
    heart: ["wave-mid", "heart"],
    present: ["present-mid", "present"],
    point: ["present-mid", "point"],
    cross: ["cross-mid", "cross"],
  };
  const SECTIONS = {
    hero: "rest", experience: "cross", skills: "think", work: "present",
    posters: "point", highlights: "thumbs", education: "heart", contact: "wave",
  };
  // Small moves while a pose is held: [drawing, ms] steps, then back to the pose.
  const BEATS = {
    rest: [[["glance", 1300]], [["wave-mid", STEP], ["glasses", 800], ["wave-mid", STEP]]],
    think: [[["think-look", 1500]]],
    thumbs: [[["thumbs-wink", 650]]],
    wave: [[["wave-tilt", 190], ["wave", 190], ["wave-tilt", 190]]],
    point: [[["present", 900]]],
  };
  const WAVE = [["wave", 260], ["wave-tilt", 190], ["wave", 190], ["wave-tilt", 190], ["wave", 380]];
  const finalFrame = (p) => INTRO[p].at(-1) || "rest";

  // Frame images. Rest is in the HTML; the others load after the page does.
  const images = {};
  const ready = new Set();
  function addImage(name, node) {
    images[name] = node;
    node.addEventListener("load", () => {
      ready.add(name);
      if (!busy && shown !== finalFrame(target)) go();
    }, { once: true });
    node.addEventListener("error", () => { delete images[name]; }, { once: true });
  }
  addImage("rest", figure.querySelector('[data-frame="rest"]'));
  ready.add("rest");
  function loadOthers() {
    for (const name of FRAMES) {
      if (images[name]) continue;
      const node = document.createElementNS("http://www.w3.org/2000/svg", "image");
      node.setAttribute("href", `assets/figure/${name}.webp`);
      node.setAttribute("width", "1024");
      node.setAttribute("height", "1536");
      node.style.opacity = "0";
      node.dataset.frame = name;
      figure.insertBefore(node, figure.firstChild);
      addImage(name, node);
    }
  }

  // Cross-fade between drawings so a move flows instead of snapping. Only
  // two drawings are ever involved: whichever is higher in the stack fades
  // (the new one in, or the old one out), so the figure never dips see-through.
  const FADE = 55, BLINK_FADE = 30;
  let shown = "rest", fading = null, fadeTimer = 0;
  function show(name) {
    if (name === shown || !ready.has(name)) return;
    const next = images[name], prev = images[shown];
    clearTimeout(fadeTimer);
    if (fading && fading !== next && fading !== prev) fading.style.opacity = "0";
    const ms = reduced() ? 0 : (name === "blink" || shown === "blink") ? BLINK_FADE : FADE;
    const nextOnTop = prev.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING;
    const top = nextOnTop ? next : prev;
    const under = nextOnTop ? prev : next;
    under.style.transition = "none";
    under.style.opacity = "1";
    top.style.transition = ms ? `opacity ${ms}ms linear` : "none";
    if (nextOnTop) { next.style.opacity = "0"; next.getBoundingClientRect(); next.style.opacity = "1"; }
    else prev.style.opacity = "0";
    fading = prev;
    // Once the fade is done, the old drawing is fully hidden.
    fadeTimer = setTimeout(() => { prev.style.transition = "none"; prev.style.opacity = "0"; fading = null; }, ms);
    shown = name;
  }

  // `pose` is the pose last reached; `target` is where we're going.
  let pose = "rest", target = "rest", busy = false, timer = 0, interruptible = false;
  // Which pose a drawing belongs to, so an interrupted move continues from
  // where the arm actually is.
  const POSE_OF = {
    rest: "rest", blink: "rest", glance: "rest", laugh: "rest",
    "wave-mid": "wave", wave: "wave", "wave-tilt": "wave", glasses: "wave",
    think: "think", "think-look": "think", "present-mid": "present", present: "present",
    point: "point", thumbs: "thumbs", "thumbs-wink": "thumbs",
    "cross-mid": "cross", cross: "cross", heart: "heart",
  };
  let section = "hero", want = "hero", sectionTimer = 0, tops = [];
  let progress = 0, started = false, clicks = 0;
  const ambientOn = () => !reduced() && !document.hidden;

  function route(from, to) {
    const a = INTRO[from], b = INTRO[to];
    let k = 0;
    while (k < a.length && k < b.length && a[k] === b[k]) k++;
    const back = a.slice(k, -1).reverse();
    const meet = k > 0 ? [a[k - 1]] : ["rest"];
    return [...back, ...meet, ...b.slice(k)].filter((name, i, list) => name !== list[i - 1]);
  }

  function run(steps, done, canInterrupt = false) {
    busy = true;
    interruptible = canInterrupt;
    clearTimeout(timer);
    clearTimeout(ambientTimer);
    const next = () => {
      // Skip drawings that are missing or still loading.
      while (steps.length && !ready.has(steps[0][0])) steps.shift();
      if (!steps.length) { busy = false; done(); return; }
      const [name, hold] = steps.shift();
      show(name);
      timer = setTimeout(next, hold);
    };
    next();
  }

  // After any move or beat: continue to a newer target, or settle and idle.
  function settle() {
    if (target !== pose || shown !== finalFrame(target)) go();
    else scheduleAmbient();
  }

  // Move to `target`, stepping through the in-betweens. A new target that
  // arrives mid-move is picked up when the current move lands.
  function go() {
    if (busy) return;
    const last = finalFrame(target);
    if (reduced()) {
      if (ready.has(last)) { show(last); pose = target; }
      return;
    }
    if (shown === last) { pose = target; scheduleAmbient(); return; }
    const steps = route(pose, target).map((name) => [name, STEP]);
    const arriving = target;
    if (arriving === "wave") steps.push(...WAVE.slice(1, 3));
    run(steps, () => {
      if (shown === finalFrame(arriving)) pose = arriving;
      settle();
    });
  }

  // A one-off move from the current pose that comes back to it.
  function beat(steps) {
    if (reduced() || busy || pose !== target) return false;
    if (!steps.every(([name]) => ready.has(name))) return false;
    run([...steps, [finalFrame(pose), 1]], settle, true);
    return true;
  }

  const waveSteps = () => [["wave-mid", STEP], ...WAVE, ["wave-mid", STEP]];
  function play(name) {
    if (pose !== "rest") return false;
    if (name === "wave") return beat(waveSteps());
    if (name === "laugh") return beat([["laugh", 950]]);
    return false;
  }

  // Blinks and beats while a pose is held. One timer at a time, a few seconds apart.
  let ambientTimer = 0;
  function scheduleAmbient() {
    clearTimeout(ambientTimer);
    if (!ambientOn()) return;
    ambientTimer = setTimeout(() => {
      if (!busy && pose === target && ambientOn()) {
        const beats = BEATS[pose] || [];
        const blink = shown === "rest" && ready.has("blink") && (Math.random() < 0.55 || !beats.length);
        if (blink) beat([["blink", 130]]);
        else if (beats.length) beat(pick(beats));
      }
      scheduleAmbient();
    }, 3200 + Math.random() * 3600);
  }

  function setSection(id) {
    section = id;
    target = SECTIONS[id] || "rest";
    // Idle moves give way at once: carry on from wherever the arm is now.
    if (busy && interruptible) {
      clearTimeout(timer);
      busy = interruptible = false;
      pose = POSE_OF[shown] || pose;
    }
    go();
  }

  function pickSection() {
    const y = scrollY + innerHeight * 0.45;
    let id = "hero";
    for (const [sid, top] of tops) if (top <= y) id = sid;
    if (id === want) return;
    want = id;
    // Wait for the scroll to settle so a fast fling doesn't flip through poses.
    clearTimeout(sectionTimer);
    sectionTimer = setTimeout(() => setSection(want), reduced() ? 0 : 240);
  }

  function measure() {
    tops = [...document.querySelectorAll("main section[id]")].map((node) => [node.id, node.getBoundingClientRect().top + scrollY]);
    pickSection();
    drawCamera();
  }

  const written = {};
  function setAttr(node, attr, value) {
    if (written[attr] === value) return;
    written[attr] = value;
    node.setAttribute(attr, value);
  }

  function drawCamera() {
    const p = reduced() ? 0 : progress;
    const desktop = 0.84 + 0.055 * smooth(p);
    // With slice, portrait screens see fewer viewBox units across. Keep the
    // figure inside that crop while leaving it centred behind the hero.
    const aspect = innerWidth / innerHeight;
    const fit = aspect * 900 / 895;
    const z = Math.min(desktop, fit);
    const fy = 541 + 13 * smooth(p) + 118 * (1 - smooth((aspect - 0.55) / 0.45));
    setAttr(cam, "transform", `translate(800 450) scale(${z.toFixed(4)}) translate(-800 ${f(-fy)})`);
    if (bgGlow) setAttr(bgGlow, "cx", f(900 - p * 110));
  }

  function scroll(p) {
    progress = p;
    drawCamera();
    pickSection();
  }

  function motionChanged() {
    clearTimeout(timer);
    busy = false;
    go();
    drawCamera();
    scheduleAmbient();
  }

  function start() {
    if (started) return;
    started = true;
    measure();
    clearTimeout(sectionTimer);
    section = want;
    target = SECTIONS[section] || "rest";
    if (document.readyState === "complete") loadOthers();
    else addEventListener("load", loadOthers, { once: true });
    addEventListener("load", measure);
    addEventListener("resize", measure, { passive: true });
    if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.body);
    document.addEventListener("visibilitychange", scheduleAmbient);
    if (!forceMotion) motion.addEventListener("change", motionChanged);
    // Clicking the open hero area makes him wave, then laugh, alternately.
    $("hero")?.addEventListener("click", (event) => {
      if (event.target.closest("a, button, input, textarea, label, [data-detail], [role='button']")) return;
      if (section === "hero" && play(clicks % 2 ? "laugh" : "wave")) clicks++;
    });
    go();
    scheduleAmbient();
    // Say hello once the wave drawings have loaded.
    if (!reduced() && section === "hero") {
      let tries = 0;
      const hello = () => setTimeout(() => {
        if (section !== "hero" || document.hidden) return;
        if (["wave-mid", "wave", "wave-tilt"].every((name) => ready.has(name))) play("wave");
        else if (++tries < 12) hello();
      }, 600);
      if (document.readyState === "complete") hello();
      else addEventListener("load", hello, { once: true });
    }
  }

  // Debug hooks: show one drawing, jump to a section, read the state.
  const _show = (name) => { clearTimeout(timer); busy = false; show(name); return shown; };
  const _go = (id) => { clearTimeout(sectionTimer); want = id; setSection(id); };
  const _state = () => ({ shown, pose, target, section, busy, ready: [...ready] });
  window.Toon = { start, scroll, play, get reduce() { return reduced(); }, _show, _go, _state };
})();
