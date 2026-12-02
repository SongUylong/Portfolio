(() => {
  // Scroll-driven cartoon: scroll position sets a target progress, and a damped
  // rAF loop eases toward it, then stops (no work while the page is still).
  const DAMPING = 6;

  const $ = (id) => document.getElementById(id);
  const cam = $("cam"), head = $("head"), feat = $("feat"), hair = $("hair");
  const earL = $("earL"), earR = $("earR"), glasses = $("glasses");
  const brows = $("brows"), mouth = $("mouth"), eyes = $("eyes"), bgGlow = $("bgGlow");
  const eyeL = $("eyeL"), eyeR = $("eyeR");
  const scrollBeam = $("scrollBeam");
  const marquee = $("marqueeTrack");
  const marquee2 = $("marqueeTrack2");
  const dim = $("contentDim");
  const locks = document.querySelector("#hair .locks");

  let target = 0, current = 0, rafId = null, lastTs = 0, lastKey = "";
  // idle gesture layered on top of the scroll pose: 0 = none, 1 = glasses, 2 = comb
  let gesture = 0, gT = 0;
  // scroll speed (0..1), drives the extra gust in the hair
  let gust = 0;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const seg = (p, a, b) => smooth(clamp((p - a) / (b - a)));
  // piecewise eased keyframes: [[progress, value], ...]
  function keys(p, k) {
    if (p <= k[0][0]) return k[0][1];
    for (let i = 1; i < k.length; i++) {
      if (p <= k[i][0]) {
        const t = smooth((p - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
        return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * t;
      }
    }
    return k[k.length - 1][1];
  }

  // ---- arm rig ----
  // Poses are in head space: wrist (wx, wy), hand angle a (0 = fingers up),
  // curl (fist), point (index stays out), thumb (thumbs-up), bend (+1 elbow
  // drops outward/down, -1 elbow lifts out to the side).
  const rot = (x, y, deg) => { const r = deg * Math.PI / 180, c = Math.cos(r), n = Math.sin(r); return [x * c - y * n, x * n + y * c]; };
  const HS = 1.3, TIP = [19 * HS, -102 * HS];
  const fromTip = (tx, ty, a) => { const [ox, oy] = rot(TIP[0], TIP[1], a); return [tx - ox, ty - oy]; };
  const P = (w, a, curl, point, thumb, bend, lean = 0) => ({ wx: w[0], wy: w[1], a, curl, point, thumb, bend, lean });
  const POSE = {
    rest: P([-250, 700], -188, 0.35, 0, 0, -1, 0),
    side: P([-380, 330], -100, 0.2, 0, 0, -1, -1.5),
    present: P([-70, 250], -36, 0, 0, 0, -1, 2),
    wave: P([-196, 34], -8, 0, 0, 0, -1, -3.5),
    comb0: P([-150, -66], 48, 0.15, 0, 0, -1, -2),
    comb1: P([24, -116], 78, 0.25, 0, 0, -1, -1),
    glasses: P(fromTip(-80, 2, 16), 16, 1, 1, 0, -1, -1.5),
    think: P([-132, -12], 38, 0.55, 0, 0, -1, -2.5),
    thumb: P([-190, 96], 0, 1, 0, 1, -1, -2),
    point: P([-206, 118], -90, 1, 1, 0, -1, -4),
  };
  const TIMELINE = [
    [0, "rest"], [0.04, "rest"], [0.065, "side"], [0.09, "wave"], [0.15, "wave"],
    [0.2, "comb0"], [0.26, "comb1"], [0.31, "glasses"], [0.38, "glasses"],
    [0.45, "think"], [0.59, "think"], [0.65, "present"], [0.73, "present"],
    [0.79, "thumb"], [0.87, "thumb"], [0.94, "point"], [1, "point"],
  ];
  function mix(A, B, t) {
    const o = {};
    for (const k in A) o[k] = A[k] + (B[k] - A[k]) * t;
    return o;
  }
  function poseAt(p) {
    for (let i = 1; i < TIMELINE.length; i++) {
      const [p1, n1] = TIMELINE[i];
      if (p <= p1) {
        const [p0, n0] = TIMELINE[i - 1];
        return mix(POSE[n0], POSE[n1], smooth(clamp((p - p0) / (p1 - p0 || 1))));
      }
    }
    return mix(POSE.point, POSE.point, 0);
  }

  const SH = [632, 672], L1 = 240, L2 = 226;
  const sleeve = $("sleeve"), sleeveShade = $("sleeveShade"), fold = $("fold"), cuff = $("cuff"), handG = $("handG");
  const torso = $("torso");
  const fo = [0, 1, 2, 3].map((i) => $("fo" + i)), fs = [0, 1, 2, 3].map((i) => $("fs" + i));
  const thO = $("thO"), thS = $("thS");
  const KNUCK = [-20, -7, 6, 19], FLEN = [30, 38, 40, 36];
  const f2 = (v) => v.toFixed(1);

  function drawArm(q, hx, hy, tilt) {
    // wrist target from head space into camera space
    const [rx, ry] = rot(q.wx, q.wy, tilt);
    const W = [hx + rx, hy + ry];
    // two-bone IK; bend can pass through 0 (straight arm) so pose changes stay continuous
    const dx = W[0] - SH[0], dy = W[1] - SH[1];
    const d = clamp(Math.hypot(dx, dy), 60, L1 + L2 - 1);
    const base = Math.atan2(dy, dx);
    const b = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const ea = base + q.bend * b;
    const E = [SH[0] + L1 * Math.cos(ea), SH[1] + L1 * Math.sin(ea)];
    let ux = W[0] - E[0], uy = W[1] - E[1];
    const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
    const R = [E[0] + ux * L2, E[1] + uy * L2];
    const C = [R[0] - ux * 16, R[1] - uy * 16];
    // one sleeve path with a rounded elbow
    sleeve.setAttribute("d", `M${f2(SH[0])} ${f2(SH[1])} L${f2(E[0])} ${f2(E[1])} L${f2(C[0])} ${f2(C[1])}`);
    // shading strip along the underside of the sleeve
    let sx = E[0] - SH[0], sy = E[1] - SH[1]; const sl = Math.hypot(sx, sy) || 1; sx /= sl; sy /= sl;
    const o1 = [-sy * 20, sx * 20], o2 = [-uy * 20, ux * 20];
    sleeveShade.setAttribute("d", `M${f2(SH[0] + o1[0])} ${f2(SH[1] + o1[1])} L${f2(E[0] + o1[0])} ${f2(E[1] + o1[1])} L${f2(C[0] + o2[0])} ${f2(C[1] + o2[1])}`);
    sleeveShade.setAttribute("stroke-width", "30");
    // a crease on the inside of the elbow
    let kx = -sx + ux, ky = -sy + uy; const kl = Math.hypot(kx, ky);
    if (kl > 0.2) {
      kx /= kl; ky /= kl;
      const m = [E[0] + kx * 24, E[1] + ky * 24];
      fold.setAttribute("d", `M${f2(m[0] - ky * 12)} ${f2(m[1] + kx * 12)} Q${f2(m[0] + kx * 6)} ${f2(m[1] + ky * 6)} ${f2(m[0] + ky * 12)} ${f2(m[1] - kx * 12)}`);
    } else fold.setAttribute("d", "");
    cuff.setAttribute("d", `M${f2(C[0])} ${f2(C[1])} L${f2(R[0] + ux * 4)} ${f2(R[1] + uy * 4)}`);
    // the hand continues from the forearm; the wrist bends at most 60 degrees
    const fa = Math.atan2(uy, ux) * 180 / Math.PI + 90;
    let rel = ((q.a + tilt - fa) % 360 + 540) % 360 - 180;
    rel = clamp(rel, -60, 60);
    handG.setAttribute("transform", `translate(${f2(R[0])} ${f2(R[1])}) rotate(${(fa + rel).toFixed(2)})`);
    // fingers
    for (let i = 0; i < 4; i++) {
      const c = i === 3 ? q.curl * (1 - q.point) : q.curl;
      const len = FLEN[i] * (1 - c * 0.74);
      const x = KNUCK[i];
      const dd = `M${x} -52 Q${f2(x - c * 4)} ${f2(-56 - len * 0.6)} ${f2(x - c * 7)} ${f2(-58 - len)}`;
      fo[i].setAttribute("d", dd); fs[i].setAttribute("d", dd);
    }
    // thumb: rests up-right, folds over a fist, or sticks out for a thumbs-up
    let tx = 0.55 + (0.12 - 0.55) * q.thumb, ty = -0.83 + (-1 + 0.83) * q.thumb;
    const tuck = q.curl * (1 - q.thumb) * 0.7;
    tx += (-0.7 - tx) * tuck; ty += (-0.5 - ty) * tuck;
    const tl = Math.hypot(tx, ty); tx /= tl; ty /= tl;
    const L = 28 + 4 * q.thumb, bx = 24, by = -26 - 12 * q.thumb;
    const td = `M${bx} ${f2(by)} L${f2(bx + tx * L)} ${f2(by + ty * L)}`;
    thO.setAttribute("d", td); thS.setAttribute("d", td);
  }

  function render(p) {
    const key = p.toFixed(4) + gesture + gT.toFixed(3) + gust.toFixed(3);
    if (key === lastKey) return;
    lastKey = key;

    // camera: wide body shot -> tight face close-up
    const z = keys(p, [[0, 0.85], [0.22, 1.05], [0.45, 1.35], [0.75, 1.6], [1, 1.9]]);
    const fy = keys(p, [[0, 520], [0.45, 440], [1, 400]]);
    cam.setAttribute("transform", `translate(800 450) scale(${z.toFixed(4)}) translate(-800 ${(-fy).toFixed(2)})`);

    // ---- head ----
    const turn = -1 + seg(p, 0, 0.06);
    const look = seg(p, 0.64, 0.67) - seg(p, 0.72, 0.75);           // glance at the posters
    const think = seg(p, 0.44, 0.47) - seg(p, 0.58, 0.61);
    const tilt = -5 * seg(p, 0.07, 0.1) + 5 * seg(p, 0.14, 0.17) + 6 * think + 5 * look
      - 5 * seg(p, 0.79, 0.81) + 5 * seg(p, 0.85, 0.88) - 4 * seg(p, 0.92, 0.95);
    const hX = 800 + turn * 10, hY = 360 + gust * 6;
    head.setAttribute("transform", `translate(${hX.toFixed(2)} ${hY.toFixed(2)}) rotate(${tilt.toFixed(2)})`);
    feat.setAttribute("transform", `translate(${(turn * 46).toFixed(2)} 0) scale(${(1 - Math.abs(turn) * 0.12).toFixed(3)} 1)`);
    hair.setAttribute("transform", `translate(${(turn * 14).toFixed(2)} 0)`);
    earL.setAttribute("opacity", clamp(1 + turn * 1.4).toFixed(3));
    earR.setAttribute("transform", `translate(${(-turn * 10).toFixed(2)} 0)`);

    // ---- arm: blend between poses along the scroll, never cut ----
    let pose = poseAt(p);
    const waveW = seg(p, 0.075, 0.09) - seg(p, 0.14, 0.155);
    const combW = seg(p, 0.19, 0.21) - seg(p, 0.25, 0.28);
    const thumbW = seg(p, 0.78, 0.8) - seg(p, 0.86, 0.88);
    const pointW = seg(p, 0.92, 0.95);
    pose.a += waveW * 22 * Math.sin((p - 0.075) * Math.PI * 2 * 30);
    pose.a += think * 9 * Math.sin(p * Math.PI * 2 * 45);
    pose.wx += think * 6 * Math.sin(p * Math.PI * 2 * 45);
    let nudge = seg(p, 0.31, 0.33) - seg(p, 0.35, 0.38);
    let push = combW;
    if (gesture) {
      const gu = seg(gT, 0, 0.25) - seg(gT, 0.75, 1);
      const g = gesture === 1 ? POSE.glasses : mix(POSE.comb0, POSE.comb1, seg(gT, 0.25, 0.7));
      // swing out to the side on the way up/down so the hand never crosses the shoulder
      pose = gu < 0.5 ? mix(pose, POSE.side, gu * 2) : mix(POSE.side, g, (gu - 0.5) * 2);
      if (gesture === 1) nudge = Math.max(nudge, seg(gT, 0.3, 0.42) - seg(gT, 0.42, 0.6));
      else push = Math.max(push, seg(gT, 0.3, 0.6) - seg(gT, 0.75, 1));
    }
    // the whole upper body leans into each gesture
    torso.setAttribute("transform", `rotate(${(pose.lean + gust * 1.5).toFixed(2)} 800 1080)`);
    drawArm(pose, hX, hY, tilt);
    glasses.setAttribute("transform", `translate(0 ${(-7 * nudge).toFixed(2)})`);
    // locks lift with the comb and blow back harder the faster you scroll
    const blow = push + gust;
    if (locks) locks.setAttribute("transform", `translate(${(blow * 12).toFixed(2)} ${(-blow * 12).toFixed(2)}) rotate(${(blow * 6).toFixed(2)} 0 -120)`);

    // ---- face ----
    const wink = seg(p, 0.8, 0.815) - seg(p, 0.845, 0.86);
    const lx = -7 * think + 8 * look, ly = -6 * think;
    eyeL.setAttribute("transform", `translate(${lx.toFixed(2)} ${ly.toFixed(2)}) translate(-42 8) scale(1 ${(1 - wink * 0.9).toFixed(3)}) translate(42 -8)`);
    eyeR.setAttribute("transform", `translate(${lx.toFixed(2)} ${ly.toFixed(2)})`);
    const smile = Math.max(waveW * 0.7, thumbW, pointW, seg(p, 0.88, 0.92));
    brows.setAttribute("transform", `translate(0 ${(-6 * smile - 7 * think).toFixed(2)})`);
    const my = 106 - smile * 4, cy = 110 + smile * 16 - think * 6;
    mouth.setAttribute("d", `M${(-22 - smile * 6 + think * 8).toFixed(2)} ${my.toFixed(2)} Q0 ${cy.toFixed(2)} ${(22 + smile * 6).toFixed(2)} ${(my - think * 4).toFixed(2)}`);

    bgGlow.setAttribute("cx", (900 - p * 120).toFixed(1));

    // icon strip slides with scroll; half its width = one full set of icons
    if (marquee) marquee.style.transform = `translate3d(${(-p * marquee.scrollWidth * 0.5).toFixed(1)}px,0,0)`;
    if (marquee2) marquee2.style.transform = `translate3d(${((p - 1) * marquee2.scrollWidth * 0.5).toFixed(1)}px,0,0)`;
  }

  function updateTarget() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    target = clamp(window.scrollY / max);
    if (scrollBeam) scrollBeam.style.transform = `scaleX(${target.toFixed(4)})`;
    // fade the cartoon back once the hero is passed; wide screens keep more of it
    if (dim) {
      const max = document.documentElement.dataset.theme === "light" ? 1 : window.innerWidth >= 1440 ? 0.55 : 0.8;
      const past = clamp((window.scrollY - window.innerHeight * 0.55) / (window.innerHeight * 0.6));
      dim.style.opacity = (past * max).toFixed(3);
    }
    // pause hair/wind animation once the hero is well out of view (saves battery)
    document.documentElement.classList.toggle("toon-off", window.scrollY > window.innerHeight * 1.1);
  }

  function tick(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    current += (target - current) * (1 - Math.exp(-DAMPING * dt));
    if (Math.abs(target - current) < 0.0004) current = target;
    gust = clamp(Math.abs(target - current) * 18);
    render(current);
    if (current !== target) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
      lastTs = 0;
    }
  }

  function schedule() {
    if (rafId === null) rafId = requestAnimationFrame(tick);
  }

  // occasional blink, skipped while the tab is hidden
  function blinkLoop() {
    setTimeout(() => {
      if (!document.hidden) {
        eyes.classList.add("blink");
        setTimeout(() => eyes.classList.remove("blink"), 130);
      }
      blinkLoop();
    }, 3500 + Math.random() * 3000);
  }

  // every so often, while resting near the top, he fixes his glasses or combs his hair
  let nextGesture = 1;
  function gestureLoop() {
    setTimeout(() => {
      if (!document.hidden && current < 0.06 && !gesture) {
        gesture = nextGesture; nextGesture = nextGesture === 1 ? 2 : 1;
        const dur = gesture === 1 ? 1600 : 2000, t0 = performance.now();
        const step = (now) => {
          gT = clamp((now - t0) / dur);
          lastKey = ""; render(current);
          if (gT < 1) requestAnimationFrame(step);
          else { gesture = 0; gT = 0; lastKey = ""; render(current); }
        };
        requestAnimationFrame(step);
      }
      gestureLoop();
    }, 6500 + Math.random() * 3500);
  }

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Headings decode from random glyphs once, the first time they appear.
  function scramble(el) {
    const glyphs = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&<>/";
    const nodes = [];
    const walk = (n) => n.childNodes.forEach((c) => (c.nodeType === 3 ? nodes.push([c, c.textContent]) : walk(c)));
    walk(el);
    const start = performance.now(), dur = 650;
    function step(now) {
      const t = Math.min(1, (now - start) / dur);
      nodes.forEach(([node, text]) => {
        const keep = Math.floor(text.length * t);
        node.textContent = text.slice(0, keep) + text.slice(keep).replace(/\S/g, () => glyphs[(Math.random() * glyphs.length) | 0]);
      });
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // Stat numbers count up once.
  function countUp(el) {
    const to = parseFloat(el.dataset.count), dec = +el.dataset.dec || 0;
    const pre = el.dataset.prefix || "", suf = el.dataset.suffix || "";
    const start = performance.now(), dur = 1100;
    function step(now) {
      const t = Math.min(1, (now - start) / dur);
      const v = to * (1 - Math.pow(1 - t, 3));
      el.textContent = pre + v.toFixed(dec) + suf;
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // Phnom Penh clock, refreshed each minute while the tab is visible.
  function startClock() {
    const el = document.getElementById("clock");
    if (!el) return;
    const fmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Phnom_Penh" });
    const tick = () => { if (!document.hidden) el.textContent = fmt.format(new Date()) + " ICT"; };
    tick();
    setTimeout(() => { tick(); setInterval(tick, 60000); }, (60 - new Date().getSeconds()) * 1000);
    document.addEventListener("visibilitychange", tick);
  }

  function initUI() {
    const io = "IntersectionObserver" in window;
    const revealElements = document.querySelectorAll(".reveal");
    if (io && !reduceMotion) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const el = entry.target;
            el.classList.add("is-visible");
            el.querySelectorAll("[data-scramble]").forEach(scramble);
            el.querySelectorAll("[data-count]").forEach(countUp);
            observer.unobserve(el);
          });
        },
        { threshold: 0, rootMargin: "0px 0px -8% 0px" }
      );
      revealElements.forEach((el) => observer.observe(el));
    } else {
      revealElements.forEach((el) => el.classList.add("is-visible"));
    }

    // highlight the current section in the desktop nav and the phone dock
    const navLinks = Array.from(document.querySelectorAll(".site-nav a, .dock a"));
    const ids = [...new Set(navLinks.map((l) => l.getAttribute("href")))];
    const sections = ids.map((id) => document.querySelector(id)).filter(Boolean);
    if (io && sections.length) {
      const navObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const id = `#${entry.target.id}`;
            navLinks.forEach((link) => link.classList.toggle("is-active", link.getAttribute("href") === id));
          });
        },
        { threshold: 0, rootMargin: "-45% 0px -50% 0px" }
      );
      sections.forEach((section) => navObserver.observe(section));
    }

    startClock();
  }

  // Project detail sheet: cards carry data-detail="<template id>"; the template is
  // cloned in on open, so its gallery images only load when someone asks for them.
  function initSheet() {
    const sheet = $("sheet"), content = $("sheetContent");
    if (!sheet || !content) return;
    // <main> is its own stacking context; lift the sheet out so it covers the header and dock
    document.body.append(sheet);
    let lastFocus = null, closeTimer = null;

    function open(id) {
      const tpl = document.getElementById(id);
      if (!tpl) return;
      show(tpl.content.cloneNode(true), 0, false);
      sheet.classList.toggle("is-cv", id === "cv-view");
    }

    // posters: lightbox over the tiles the current filter shows, starting at the clicked one
    function openPoster(tile) {
      const tiles = tile.dataset.group
        ? [...document.querySelectorAll(`.zoom-tile[data-group="${tile.dataset.group}"]`)]
        : [...document.querySelectorAll(".poster-tile:not([hidden])")];
      const start = Math.max(0, tiles.indexOf(tile));
      const frag = document.createDocumentFragment();
      const gallery = document.createElement("div");
      gallery.className = "sheet-gallery";
      tiles.forEach((t, k) => {
        const img = document.createElement("img");
        img.alt = t.dataset.title; img.decoding = "async";
        if (Math.abs(k - start) > 1) img.loading = "lazy";
        img.src = t.dataset.full;
        gallery.append(img);
      });
      const body = document.createElement("div");
      body.className = "sheet-body";
      body.innerHTML = '<span class="badge"></span><h3 class="sheet-title"></h3>';
      frag.append(gallery, body);
      sheet.classList.remove("is-cv");
      show(frag, start, true, (i) => {
        body.querySelector(".badge").textContent = tiles[i].dataset.org;
        body.querySelector(".sheet-title").textContent = tiles[i].dataset.title;
      });
    }

    function show(frag, start, poster, onSlide) {
      clearTimeout(closeTimer);
      sheet.classList.toggle("is-poster", poster);
      content.replaceChildren(frag);
      const gallery = content.querySelector(".sheet-gallery");
      const title = content.querySelector(".sheet-title");
      if (title) title.id = "sheetTitle";
      if (gallery) {
        const media = document.createElement("div");
        media.className = "sheet-media";
        gallery.replaceWith(media);
        media.append(gallery);
        const n = gallery.children.length;
        if (n > 1) {
          const count = document.createElement("span");
          count.className = "sheet-count";
          const mk = (cls, label, ch, dir) => {
            const b = document.createElement("button");
            b.type = "button"; b.className = `sheet-nav ${cls}`; b.setAttribute("aria-label", label); b.textContent = ch;
            b.addEventListener("click", () => gallery.scrollBy({ left: dir * gallery.clientWidth, behavior: reduceMotion ? "auto" : "smooth" }));
            return b;
          };
          const prev = mk("prev", "Previous image", "‹", -1), next = mk("next", "Next image", "›", 1);
          media.append(prev, next, count);
          let lastI = -1;
          const sync = () => {
            const i = Math.round(gallery.scrollLeft / Math.max(1, gallery.clientWidth));
            if (i === lastI) return;
            lastI = i;
            count.textContent = `${String(i + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`;
            prev.hidden = i <= 0; next.hidden = i >= n - 1;
            if (onSlide) onSlide(i);
          };
          gallery.addEventListener("scroll", sync, { passive: true });
          gallery._sync = sync;
        }
      }
      lastFocus = document.activeElement;
      sheet.hidden = false;
      document.documentElement.classList.add("sheet-lock");
      requestAnimationFrame(() => requestAnimationFrame(() => sheet.classList.add("is-open")));
      content.scrollTop = 0;
      const g = content.querySelector(".sheet-gallery");
      if (g) {
        // jump to the start slide once the sheet has layout
        requestAnimationFrame(() => { g.scrollLeft = start * g.clientWidth; if (g._sync) g._sync(); });
        if (!g._sync && onSlide) onSlide(0);
      }
      sheet.querySelector(".sheet-close").focus({ preventScroll: true });
    }

    function close() {
      if (sheet.hidden) return;
      sheet.classList.remove("is-open");
      document.documentElement.classList.remove("sheet-lock");
      closeTimer = setTimeout(() => { sheet.hidden = true; content.replaceChildren(); }, reduceMotion ? 0 : 320);
      if (lastFocus) lastFocus.focus({ preventScroll: true });
    }

    document.addEventListener("click", (ev) => {
      if (ev.target.closest("[data-close]")) return close();
      const tile = ev.target.closest(".poster-tile, .zoom-tile");
      if (tile) return openPoster(tile);
      const tab = ev.target.closest(".pf-tab");
      if (tab) {
        const f = tab.dataset.filter;
        document.querySelectorAll(".pf-tab").forEach((t) => {
          const on = t === tab;
          t.classList.toggle("is-active", on);
          t.setAttribute("aria-pressed", on);
        });
        document.querySelectorAll(".poster-tile").forEach((t) => { t.hidden = f !== "all" && t.dataset.org !== f; });
        return;
      }
      const card = ev.target.closest("[data-detail]");
      // links inside a card keep working as links
      if (!card || (ev.target.closest("a") && !ev.target.closest(".more-btn"))) return;
      ev.preventDefault();
      open(card.dataset.detail);
    });
    document.addEventListener("keydown", (ev) => {
      if (sheet.hidden) return;
      if (ev.key === "Escape") close();
      if (ev.key === "Tab") {
        const f = [...sheet.querySelectorAll("button, a[href]")].filter((el) => !el.hidden);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
    });
  }
  initSheet();

  // Light/dark theme. The new theme grows in as a circle from the bottom-left corner.
  (function initTheme() {
    const btn = $("themeToggle");
    if (!btn) return;
    const meta = document.querySelector('meta[name="theme-color"]');
    const apply = (t) => {
      if (t === "light") document.documentElement.dataset.theme = "light";
      else delete document.documentElement.dataset.theme;
      btn.setAttribute("aria-label", t === "light" ? "Switch to dark theme" : "Switch to light theme");
      if (meta) meta.content = t === "light" ? "#f7f3ec" : "#001029";
      try { localStorage.setItem("theme", t); } catch (e) {}
      updateTarget();
    };
    apply(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    btn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      if (!document.startViewTransition || reduceMotion) return apply(next);
      const h = window.innerHeight, r = Math.hypot(window.innerWidth, h);
      const vt = document.startViewTransition(() => apply(next));
      vt.ready.then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at 0px ${h}px)`, `circle(${r}px at 0px ${h}px)`] },
          { duration: 800, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }
        );
      });
    });
  })();

  window.addEventListener("scroll", () => { updateTarget(); schedule(); }, { passive: true });
  window.addEventListener("resize", () => { updateTarget(); schedule(); }, { passive: true });

  initUI();
  updateTarget();
  current = target;
  render(current);
  if (!reduceMotion) {
    blinkLoop();
    gestureLoop();
    const title = document.querySelector(".hero-title");
    if (title) scramble(title);
  }
})();
