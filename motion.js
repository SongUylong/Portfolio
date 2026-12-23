/* Page motion. One frame loop serves every scroll and pointer effect, and it stops as
   soon as everything has settled. Positions are measured once (on load, resize or a
   layout change), never inside a frame. Simple reveals are CSS (motion.css); this file
   only adds the classes. window.Motion is what main.js talks to. */
(() => {
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const all = (sel, el = document) => [...el.querySelectorAll(sel)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (v) => { const t = clamp(v); return 1 - Math.pow(1 - t, 3); };
  const on = () => root.classList.contains("motion");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const toon = window.Toon || null;
  const phone = innerWidth < 900; // at load: phones get the same scenes built from far fewer moving layers

  /* ---------- text and order: done before the first paint ---------- */
  function split(el) {
    let n = 0;
    const label = el.innerText.replace(/\s+/g, " ").trim();
    const walk = (node) => {
      for (const c of [...node.childNodes]) {
        if (c.nodeType === 1 && c.tagName !== "BR") { walk(c); continue; }
        if (c.nodeType !== 3 || !c.textContent.trim()) continue;
        const frag = document.createDocumentFragment();
        for (const part of c.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (!part.trim()) { frag.append(" "); continue; }
          const word = document.createElement("span");
          word.className = "word"; word.setAttribute("aria-hidden", "true");
          // phones move whole words (each moving piece is a layer of its own); the name in the hero keeps its letters
          for (const ch of phone && !el.closest(".hero-title") ? [part] : part) {
            const s = document.createElement("span");
            s.className = "ch"; s.textContent = ch;
            s.style.setProperty("--n", n); s.style.setProperty("--rot", `${n % 2 ? -16 : 20}deg`);
            n += ch.length > 1 ? 3 : 1;
            word.append(s);
          }
          frag.append(word);
        }
        c.replaceWith(frag);
      }
    };
    walk(el);
    el.setAttribute("aria-label", label);
  }
  all("[data-split]").forEach(split);

  const order = (sel, max = 12) => all(sel).forEach((list) => [...list.children].forEach((c, i) => c.style.setProperty("--i", Math.min(i, max))));
  order(".tile-grid, .chip-row, .job-points, .prog-did, .prog-stats, .mini-stats, .wins ul, .contact-card", 14);

  // Terminal: commands are typed, answers print once the command is done.
  (function terminal() {
    const pre = document.querySelector(".term-body");
    if (!pre) return;
    const lines = pre.innerHTML.split("\n");
    let t = 0.75;
    pre.innerHTML = lines.map((html) => {
      const typed = html.includes('class="p"'), len = html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").length;
      const dur = typed ? len * 0.034 : 0.25, at = t;
      t += typed ? dur + 0.16 : 0.09;
      return `<span class="tl${typed ? "" : " is-out"}" style="--len:${len};--dur:${dur.toFixed(2)}s;--at:${at.toFixed(2)}s">${html}</span>`;
    }).join("");
  })();
  all(".term, .readout, .hero-title").forEach((el) => el.classList.add("reveal"));

  /* ---------- reveals ---------- */
  function scramble(el) { // labels are monospaced, so shuffling glyphs moves nothing around them
    const glyphs = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&<>/", text = el.textContent, start = performance.now();
    (function step(now) {
      const t = clamp((now - start) / 700), keep = Math.floor(text.length * t);
      el.textContent = text.slice(0, keep) + text.slice(keep).replace(/[^\s/&]/g, () => glyphs[(Math.random() * glyphs.length) | 0]);
      if (t < 1) requestAnimationFrame(step);
    })(start);
  }
  function countUp(el) { // "US$10K", "4,000+", "~70": count the number, keep the rest
    const text = el.textContent, m = text.match(/^(.*?)([\d,]+)(.*)$/);
    if (!m) return;
    const to = +m[2].replace(/,/g, ""), commas = m[2].includes(","), start = performance.now();
    let shown = 0;
    (function step(now) {
      const t = clamp((now - start) / 1300), n = Math.round(to * (1 - Math.pow(1 - t, 4)));
      if (t < 1 && phone && now - shown < 60) { requestAnimationFrame(step); return; }
      shown = now;
      (el.firstChild || el).textContent = t < 1 ? m[1] + (commas ? n.toLocaleString("en-US") : n) + m[3] : text;
      if (t < 1) requestAnimationFrame(step);
    })(start);
  }
  function show(el) {
    if (el.classList.contains("is-in")) return;
    el.classList.add("is-in");
    all("[data-split]", el).forEach((s) => s.classList.add("is-in"));
    if (!on()) return;
    if (!phone) all("[data-scramble]", el).forEach(scramble); // new text every frame means a new layout every frame
    all("[data-count]", el).forEach(countUp);
  }
  const seen = new IntersectionObserver((entries) => {
    for (const x of entries) if (x.isIntersecting) { show(x.target); seen.unobserve(x.target); }
  }, { rootMargin: "0px 0px -9% 0px" });
  const watch = (sel) => all(sel).forEach((el) => seen.observe(el));

  /* ---------- the loop ---------- */
  const S = { y: scrollY, W: innerWidth, H: innerHeight, max: 1, smoothY: scrollY, speed: 0, px: 0, py: 0, mx: 0, my: 0 };
  let raf = 0, last = 0, lastY = scrollY, nowY = scrollY;
  const drivers = []; // { el, live, measure(), step(dt) -> still moving? }
  function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
  // Phones differ a lot, so watch the real frame times while scrolling and step down if they stay long.
  if (phone && navigator.deviceMemory <= 3) root.classList.add("is-lite"); // Android tells; other browsers leave it to pace()
  let late = 0, avg = 16;
  function pace(ms) {
    if (ms > 250 || performance.now() < 3000) return; // a pause or the page still loading, not a slow frame
    avg += (ms - avg) * 0.06;
    late = avg > 22 ? late + 1 : 0;
    if (late < 24) return;
    late = 0; avg = 16;
    root.classList.add("is-slow", "is-lite");
    toon?.slower();
  }
  function frame(ts) {
    raf = 0;
    if (last && phone) pace(ts - last);
    const dt = last ? clamp((ts - last) / 1000, 0.001, 0.05) : 0.016;
    last = ts;
    S.y = nowY;
    const v = (S.y - lastY) / dt;
    lastY = S.y;
    S.speed += (v - S.speed) * (1 - Math.exp(-dt * 12));
    if (Math.abs(S.speed) < 4) S.speed = 0;
    S.smoothY += (S.y - S.smoothY) * (1 - Math.exp(-dt * 7));
    if (Math.abs(S.y - S.smoothY) < 0.3) S.smoothY = S.y;
    S.mx += (S.px - S.mx) * (1 - Math.exp(-dt * 6)); S.my += (S.py - S.my) * (1 - Math.exp(-dt * 6));
    if (Math.abs(S.px - S.mx) + Math.abs(S.py - S.my) < 0.002) { S.mx = S.px; S.my = S.py; }
    let busy = S.speed !== 0 || S.smoothY !== S.y || S.mx !== S.px || S.my !== S.py;
    for (const d of drivers) if (d.live) busy = d.step(dt) || busy;
    if (busy) raf = requestAnimationFrame(frame);
  }
  const nearby = new IntersectionObserver((entries) => {
    for (const x of entries) for (const d of drivers) if (d.el === x.target) { d.live = x.isIntersecting; if (d.live) kick(); }
  }, { rootMargin: "15% 0px" });
  function drive(el, d) {
    if (!el) return null;
    d.el = el; d.live = false; drivers.push(d); nearby.observe(el);
    return d;
  }
  const topOf = (el) => el.getBoundingClientRect().top + scrollY;

  const header = document.querySelector(".site-header");
  let turnY = scrollY;

  /* backdrop: camera, dimming, glow, props, progress line */
  const player = $("player");
  let shownTop = 0, shownEnd = 0; // the stretch after the hero where he turns his back and nothing covers him
  const dim = $("contentDim"), beam = $("scrollBeam"), props = $("props"), glows = all(".glow");
  const freeBeam = CSS.supports("animation-timeline: scroll()"); // then motion.css moves it without any script
  let lastDim = -1, isPast = false, spotUntil = 0;
  // Bring the figure forward for a moment, e.g. while he changes clothes behind phone content.
  function spotlight(ms) {
    if (!on()) return;
    spotUntil = performance.now() + ms;
    dim.classList.add("is-spot"); kick();
    setTimeout(() => { if (performance.now() >= spotUntil - 20) { kick(); setTimeout(() => dim.classList.remove("is-spot"), 700); } }, ms);
  }
  drivers.push({
    live: true,
    measure() { shownTop = player ? topOf(player) : S.H; shownEnd = shownTop + (player ? player.offsetHeight : 0); },
    step() {
      const m = on() ? 1 : 0, small = S.W < 900, p = clamp(S.smoothY / S.max);
      if (!freeBeam) beam.style.transform = `scaleX(${clamp(S.y / S.max).toFixed(4)})`;
      const light = root.dataset.theme === "light", most = light ? (S.W >= 1440 ? 0.8 : 1) : S.W >= 1440 ? 0.42 : S.W >= 900 ? 0.55 : 0.84;
      // on phones the end of the hero lies over him; then he is clear until the first cards arrive
      const early = small ? Math.min(clamp((S.y - S.H * 0.55) / (S.H * 0.3)), clamp((shownTop - S.H * 0.42 - S.y) / (S.H * 0.25))) : 0;
      const late = clamp((S.y - shownEnd + S.H * (player ? 0.5 : 0.45)) / (S.H * 0.5));
      const d = +(Math.max(early, late) * most * (performance.now() < spotUntil ? 0.35 : 1)).toFixed(3);
      if (d !== lastDim) { dim.style.opacity = d; lastDim = d; }
      const past = S.y > shownEnd - S.H * 0.1;
      if (past !== isPast) { isPast = past; root.classList.toggle("past-hero", past); }
      tuck(S.y);
      if (toon) toon.scroll(p, S.speed * m, -S.mx * 12 * m, -S.my * 7 * m, S.y);
      if (m) {
        const gx = S.mx * 46, gy = S.my * 34 - p * 60;
        if (!small) for (const g of glows) g.style.transform = `translate3d(${gx.toFixed(1)}px,${gy.toFixed(1)}px,0)`;
        const drag = clamp(S.speed / 2600, -1, 1) * -26;
        for (const q of propList) if (q.on) put(q,
          `translate3d(${(q.x + S.mx * -34 * q.z).toFixed(1)}px,${(q.y + (S.my * -24 + drag) * q.z - (small ? (S.y - q.from) * 0.35 * q.z : 0)).toFixed(1)}px,0)`);
      }
      return false;
    },
  });

  /* crossing ribbons: driven by scroll, gliding on for a moment after it stops */
  const ribbons = $("ribbons");
  if (ribbons) {
    const tracks = all(".ribbon-track", ribbons).map((el, i) => ({ el, dir: i ? 1 : -1, half: 1 }));
    drive(ribbons, {
      measure() { for (const t of tracks) t.half = t.el.scrollWidth / 2 || 1; },
      step() {
        if (!on()) return false;
        const lean = clamp(S.speed / 3000, -1, 1) * -9;
        for (const t of tracks) {
          const x = (((S.smoothY * (t.dir > 0 ? 0.62 : 0.5)) % t.half) + t.half) % t.half;
          t.el.style.transform = `translate3d(${(t.dir > 0 ? -x : x - t.half).toFixed(1)}px,0,0) skewX(${(lean * t.dir).toFixed(2)}deg)`;
        }
        return false;
      },
    });
  }

  /* experience: the beam runs down the timeline */
  const timeline = $("timeline");
  if (timeline) {
    const line = timeline.querySelector(".tl-beam"), dot = timeline.querySelector(".tl-head"), nodes = all(".tl-node", timeline);
    let top = 0, h = 1, ys = [], cur = 0, lit = 0;
    drive(timeline, {
      measure() {
        top = topOf(timeline); h = timeline.offsetHeight - 16;
        ys = nodes.map((n) => n.parentElement.offsetTop + 24);
      },
      step(dt) {
        if (!on()) return false;
        const want = clamp((S.y + S.H * 0.6 - top) / h);
        cur += (want - cur) * (1 - Math.exp(-dt * 9));
        if (Math.abs(want - cur) < 0.0005) cur = want;
        line.style.transform = `scaleY(${cur.toFixed(4)})`;
        dot.style.transform = `translate3d(0,${(cur * h).toFixed(1)}px,0)`;
        const count = ys.filter((y) => cur * h + 8 >= y).length;
        if (count !== lit) { lit = count; nodes.forEach((n, i) => n.classList.toggle("is-lit", i < count)); }
        return cur !== want;
      },
    });
  }

  /* work: a pinned sideways gallery on wide screens, a swipe carousel on phones */
  const work = $("work"), track = $("workTrack");
  let gallery = null;
  if (work && track) {
    const cards = all(".project-card", track).map((el) => ({ el, img: el.querySelector(".thumb img"), name: el.querySelector("h3").textContent, x: 0, w: 1, seen: false }));
    const bar = $("workBar"), rocket = $("workRocket"), now = $("workNow"), name = $("workName");
    let pinned = false, top = 0, run = 1, travel = 1, start = 0, cur = null, barW = 1, focus = -1;
    const hud = (t, i) => {
      bar.style.transform = `scaleX(${t.toFixed(4)})`;
      rocket.style.transform = `translate3d(${(t * barW).toFixed(1)}px,0,0) rotate(45deg)`;
      if (i === focus) return;
      cards[focus]?.el.classList.remove("is-focus");
      focus = i;
      cards[i].el.classList.add("is-focus");
      now.textContent = String(i + 1).padStart(2, "0"); name.textContent = cards[i].name;
    };
    const release = () => {
      root.classList.remove("pin-work"); work.style.removeProperty("--work-h"); track.style.transform = "";
      for (const c of cards) { c.el.style.transform = ""; if (c.img) c.img.style.transform = ""; }
      cur = null;
    };
    gallery = drive(work, {
      measure() {
        const want = on() && S.W >= 1000 && S.H >= 620;
        if (!want) { if (focus < 0) hud(0, 0); if (pinned) release(); pinned = false; barW = $("workBar").parentElement.offsetWidth; return; }
        pinned = true;
        root.classList.add("pin-work");
        track.style.transform = "none";
        const pad = parseFloat(getComputedStyle(work.firstElementChild).paddingLeft);
        for (const c of cards) { c.x = c.el.offsetLeft - track.offsetLeft; c.w = c.el.offsetWidth; }
        const end = cards.at(-1);
        start = S.W * 0.585 - pad;                       // first card begins right of the figure
        travel = start + end.x + end.w / 2 + pad - S.W / 2; // last card ends in the middle
        run = travel * 0.82;
        work.style.setProperty("--work-h", `${Math.round(S.H + run)}px`);
        top = topOf(work); barW = bar.parentElement.offsetWidth;
        for (const c of cards) c.mid = pad + c.x + c.w / 2;
      },
      step(dt) {
        if (!pinned) return false;
        const want = clamp((S.y - top) / run);
        if (cur === null) cur = want;
        cur += (want - cur) * (1 - Math.exp(-dt * 10));
        if (Math.abs(want - cur) < 0.0002) cur = want;
        // cards sweep in while the section is still arriving
        const enter = 1 - ease((S.y - top + S.H * 0.9) / (S.H * 0.95));
        const x = start - cur * travel + enter * S.W * 0.45;
        track.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
        let best = 0, bd = 9;
        cards.forEach((c, i) => {
          const d = (c.mid + x - S.W / 2) / S.W, far = Math.abs(d);
          if (far < bd) { bd = far; best = i; }
          if (far > 0.95) { if (c.seen) { c.seen = false; c.el.style.willChange = "auto"; } return; } // off screen: no layer, still reachable by keyboard
          if (!c.seen) { c.seen = true; c.el.style.willChange = ""; }
          const t = clamp(d * 1.5, -1, 1);
          c.el.style.transform = `perspective(1300px) translate3d(0,${(Math.abs(t) * 20).toFixed(1)}px,${(-Math.abs(t) * 130).toFixed(1)}px) rotateY(${(t * -17).toFixed(2)}deg)`;
          if (c.img) c.img.style.transform = `translate3d(${(t * 3.5).toFixed(2)}%,0,0)`;
        });
        hud(cur, best);
        return cur !== want;
      },
    });
    for (const c of cards) c.seen = true;
    // tabbing to a card brings it to the middle
    track.addEventListener("focusin", (ev) => {
      const c = pinned && cards.find((k) => k.el.contains(ev.target));
      if (!c || !ev.target.matches(":focus-visible")) return;
      work.firstElementChild.scrollLeft = 0;
      scrollTo({ top: top + clamp((start + c.mid - S.W / 2) / travel) * run, behavior: "instant" });
    });
    let ticking = false; // phones: the rocket follows the swipe
    track.addEventListener("scroll", () => {
      if (pinned || ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const t = clamp(track.scrollLeft / Math.max(1, track.scrollWidth - track.clientWidth));
        hud(t, Math.round(t * (cards.length - 1)));
      });
    }, { passive: true });
  }

  /* highlights: each card slides over the one before, which steps back */
  const list = $("progList");
  if (list) {
    const cards = all(".prog-card", list);
    let tops = [], stack = false, base = 96;
    drive(list, {
      measure() {
        list.classList.remove("is-stack");
        for (const c of cards) c.style.transform = "";
        base = S.W >= 900 ? 104 : 84;
        const room = S.H - base - (S.W >= 900 ? 40 : 96) - cards.length * 12;
        stack = on() && cards.every((c) => c.offsetHeight <= room);
        if (!stack) return;
        tops = cards.map(topOf);
        list.style.setProperty("--stack-top", `${base}px`);
        cards.forEach((c, i) => c.style.setProperty("--k", i));
        list.classList.add("is-stack");
      },
      step() {
        if (!stack || S.W < 900) return false;
        let over = 0; // how much of the pile already lies on this card
        for (let i = cards.length - 1; i >= 0; i--) {
          cards[i].style.transform = over ? `scale(${(1 - over * 0.045).toFixed(4)})` : "";
          over += clamp(1 - (tops[i] - S.y - base - i * 12) / (S.H * 0.7));
        }
        return false;
      },
    });
  }

  /* ---------- props round the figure ---------- */
  // [name, x%, y%, size, tilt, depth]; wide screens, then phones (hero only)
  const SCENES = {
    hero: [["laptop", 80, 27, 205, 6, 0.9], ["rocket", 92, 15, 104, 0, 1.5], ["coffee", 65, 21, 74, 8, 1.2], ["pencil", 40.5, 17, 92, 0, 1.4]],
    player: [["paddle", 18, 26, 156, 0, 0.9], ["ball", 80, 24, 150, 0, 1.4], ["medal", 86, 62, 92, 8, 1.2]],
    experience: [["briefcase", 15, 74, 196, -7, 0.9], ["coffee", 31, 60, 74, 10, 1.4], ["chat", 37, 22, 116, -6, 1.2]],
    skills: [["gear", 14, 72, 190, 0, 0.9], ["database", 30, 62, 104, 8, 1.3], ["terminal", 36, 21, 148, -8, 1.2]],
    work: [["phone", 86, 20, 78, 10, 1.2], ["laptop", 73, 19, 168, -4, 0.9]],
    posters: [["swatches", 15, 78, 206, -6, 0.9], ["pencil", 32, 62, 112, 0, 1.4]],
    highlights: [["trophy", 14, 71, 184, -6, 0.9], ["medal", 30, 58, 84, 9, 1.3], ["globe", 37, 20, 104, 0, 1.2]],
    education: [["books", 15, 75, 204, 4, 0.9], ["globe", 32, 60, 110, 0, 1.3]],
    contact: [["envelope", 14, 85, 166, -8, 0.9]],
  };
  const SMALL = { hero: [["laptop", 17, 23, 86, -8, 0.9], ["rocket", 84, 17, 76, 0, 1.4], ["pencil", 86, 36, 54, 0, 1.2]], player: [["paddle", 16, 21, 92, 0, 0.8], ["ball", 85, 17, 84, 0, 1.2]] };
  const GLOW = { hero: "a", player: "c", experience: "b", skills: "c", work: "a", posters: "c", highlights: "a", education: "b", contact: "a" };
  let propList = [], scene = "hero", ready = false;
  function buildProps() {
    const small = S.W < 900, H = props.offsetHeight, u = small ? clamp(S.W / 390, 0.85, 1.7) : clamp(S.W / 1440, 0.72, 1.3) * clamp(S.H / 860, 0.74, 1);
    props.replaceChildren(); propList = [];
    for (const [id, items] of Object.entries(small ? SMALL : SCENES)) items.forEach(([name, x, y, size, tilt, z], i) => {
      const el = document.createElement("div"), span = document.createElement("span"), img = new Image(), w = size * u;
      el.className = "prop"; el.style.width = `${w}px`;
      el.style.setProperty("--i", i); el.style.setProperty("--r", `${tilt}deg`); el.style.setProperty("--t", `${(3.6 + (i * 1.3) % 2.4).toFixed(1)}s`);
      const q = { el, img, id, src: `assets/props/${name}.webp`, x: S.W * x / 100 - w / 2, y: H * y / 100 - w * 0.42, z, from: id === "player" ? shownTop : 0, on: false };
      el.style.transform = `translate3d(${q.x}px,${q.y}px,0)`;
      img.alt = ""; img.decoding = "async"; span.append(img); el.append(span); props.append(el); propList.push(q);
    });
    setScene(scene);
  }
  function setScene(id) {
    const from = scene;
    scene = id;
    root.dataset.scene = id; root.dataset.glow = GLOW[id] || "a";
    if (!ready) return;
    const next = Object.keys(SCENES)[Object.keys(SCENES).indexOf(id) + 1];
    for (const q of propList) {
      if ((q.id === id || q.id === next) && !q.img.src) q.img.src = q.src; // this scene, and the one after it
      q.on = q.id === id;
      q.el.classList.toggle("is-on", q.on);
    }
    kick();
    if (id === "contact" && from !== "contact") fly();
  }
  // Contact: a paper plane loops across the page, leaving a dotted trail.
  let plane = null, flownAt = -1e9;
  function fly() {
    if (!on() || !props.animate || !CSS.supports("offset-path", 'path("M0 0")') || performance.now() - flownAt < 12000) return;
    flownAt = performance.now();
    const W = S.W, H = props.offsetHeight, x = (v) => (v * W).toFixed(0), y = (v) => (v * H).toFixed(0);
    const d = `M ${-90} ${y(0.82)} C ${x(0.2)} ${y(0.9)} ${x(0.34)} ${y(0.62)} ${x(0.36)} ${y(0.42)} C ${x(0.38)} ${y(0.2)} ${x(0.2)} ${y(0.2)} ${x(0.22)} ${y(0.4)} C ${x(0.25)} ${y(0.66)} ${x(0.6)} ${y(0.5)} ${x(0.72)} ${y(0.3)} S ${x(0.95)} ${y(0.08)} ${W + 120} ${y(0.02)}`;
    plane?.remove();
    plane = document.createElement("div"); plane.className = "plane";
    const w = clamp(W * 0.085, 64, 122), dur = 3400, easing = "cubic-bezier(0.45, 0.05, 0.4, 1)";
    plane.innerHTML = `<img src="assets/props/plane.webp" alt="" style="display:block;width:${w}px;rotate:24deg">`;
    plane.style.cssText = `position:absolute;left:0;top:0;offset-path:path("${d}");offset-rotate:auto;offset-anchor:50% 50%`;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    const len = path.getTotalLength(), dots = phone ? 12 : 26;
    for (let i = 1; i < dots; i++) {
      const p = path.getPointAtLength(len * i / dots), dot = document.createElement("i");
      dot.className = "trail"; dot.style.translate = `${p.x}px ${p.y}px`;
      props.append(dot);
      // reach each dot as the plane passes: invert the easing roughly with a smoothstep
      const u = i / dots, t = 0.5 - Math.sin(Math.asin(1 - 2 * u) / 3);
      dot.animate([{ opacity: 0, scale: 0.2 }, { opacity: 0.8, scale: 1, offset: 0.12 }, { opacity: 0, scale: 0.4 }], { duration: 1500, delay: t * dur, fill: "both" }).finished.then(() => dot.remove(), () => {});
    }
    props.append(plane);
    plane.animate([{ offsetDistance: "0%" }, { offsetDistance: "100%" }], { duration: dur, easing, fill: "both" }).finished.then(() => plane?.remove(), () => {});
  }
  if (toon) toon.onScene(setScene);

  /* ---------- design wall ---------- */
  const wall = $("posterWall"), tiles = wall ? all(".poster-tile", wall) : [];
  let cols = 0;
  function layWall(force) { // shortest column first, from the sizes in the HTML
    if (!wall) return;
    const n = S.W >= 900 ? 4 : S.W >= 640 ? 3 : 2;
    if (n === cols && !force) return;
    cols = n;
    const col = Array.from({ length: n }, () => { const d = document.createElement("div"); d.className = "wall-col"; return d; }), h = col.map(() => 0);
    for (const t of tiles) {
      if (t.hidden) continue;
      const img = t.querySelector("img"), i = h.indexOf(Math.min(...h));
      t.style.setProperty("--i", i);
      h[i] += img.getAttribute("height") / img.getAttribute("width") + 0.06;
      col[i].append(t);
    }
    const parked = tiles.filter((t) => t.hidden);
    wall.classList.add("is-cols");
    wall.replaceChildren(...col, ...parked);
  }
  // Run a DOM change as a view transition where the browser can, plainly where it can't.
  function morph(change, names) {
    if (!on() || !document.startViewTransition) { change(); return null; }
    names?.(true);
    const vt = document.startViewTransition(change);
    vt.finished.finally(() => names?.(false));
    return vt;
  }
  function filterWall(match) {
    const inView = (t) => { const r = t.getBoundingClientRect(); return !t.hidden && r.bottom > -80 && r.top < S.H + 80; };
    const change = () => { tiles.forEach((t) => { t.hidden = !match(t); if (!t.hidden) t.classList.add("is-in"); }); layWall(true); };
    const named = tiles.filter(inView);
    morph(() => { change(); tiles.forEach((t, i) => { t.style.viewTransitionName = inView(t) || named.includes(t) ? `tile-${i}` : ""; }); },
      (start) => tiles.forEach((t, i) => { t.style.viewTransitionName = start && named.includes(t) ? `tile-${i}` : ""; }));
    remeasure();
  }

  /* ---------- pointer ---------- */
  if (finePointer) {
    let lit = null, pull = null, tile = null;
    const MAGNET = ".cta-pill, .cta-ghost, .header-cv, .theme-toggle, .social-icons > a, .brand";
    addEventListener("pointermove", (ev) => {
      stir();
      if (toon) toon.pointer(ev.clientX, ev.clientY);
      if (!on()) return;
      S.px = ev.clientX / S.W * 2 - 1; S.py = ev.clientY / S.H * 2 - 1;
      kick();
      const el = ev.target.closest ? ev.target : null;
      const panel = el?.closest(".panel");
      if (panel !== lit) { lit?.classList.remove("is-lit"); panel?.classList.add("is-lit"); lit = panel; }
      if (panel) {
        const r = panel.getBoundingClientRect();
        panel.style.setProperty("--mx", `${(ev.clientX - r.left).toFixed(0)}px`); panel.style.setProperty("--my", `${(ev.clientY - r.top).toFixed(0)}px`);
      }
      const m = el?.closest(MAGNET); // buttons lean toward the pointer
      if (m !== pull) { if (pull) pull.style.translate = ""; pull = m; }
      if (m) {
        const r = m.getBoundingClientRect(), dx = ev.clientX - r.left - r.width / 2, dy = ev.clientY - r.top - r.height / 2;
        m.style.translate = `${clamp(dx * 0.22, -12, 12).toFixed(1)}px ${clamp(dy * 0.3, -9, 9).toFixed(1)}px`;
      }
      const t = el?.closest(".poster-tile");
      if (t) {
        const r = t.getBoundingClientRect();
        t.style.setProperty("--ry", `${(((ev.clientX - r.left) / r.width - 0.5) * 22).toFixed(1)}deg`);
        t.style.setProperty("--rx", `${(((ev.clientY - r.top) / r.height - 0.5) * -18).toFixed(1)}deg`);
      }
      tile = t;
    }, { passive: true });
    root.addEventListener("pointerleave", () => { S.px = S.py = 0; if (pull) pull.style.translate = ""; pull = null; lit?.classList.remove("is-lit"); lit = null; kick(); });
  } else if (toon) { // touch: he looks where you tap
    addEventListener("pointerdown", (ev) => { stir(); toon.pointer(ev.clientX, ev.clientY); }, { passive: true });
  }

  /* ---------- header, nav marker, rest ---------- */
  function moveNav(link) {
    if (!link) { all(".nav-pill").forEach((p) => p.classList.remove("is-on")); return; } // back at the top
    const nav = link.parentElement;
    let pill = nav.querySelector(".nav-pill");
    if (!pill) { pill = document.createElement("span"); pill.className = "nav-pill"; nav.prepend(pill); }
    if (!nav.offsetWidth) return;
    const pad = nav.classList.contains("dock") ? 0 : 8;
    pill.style.width = `${link.offsetWidth + pad * 2}px`; pill.style.height = `${link.offsetHeight + (pad ? 8 : 0)}px`;
    pill.style.transform = `translate3d(${link.offsetLeft - pad - pill.offsetLeft}px,${link.offsetTop - (pad ? 4 : 0)}px,0)`;
    pill.classList.add("is-on");
  }
  let still = 0;
  function tuck(y) { // phones: the header steps aside while reading down
    if (S.W >= 900 || Math.abs(y - turnY) < 14) return;
    if (y < 120 || y < turnY - 14) { header.classList.remove("is-tucked"); turnY = y; }
    else if (y > turnY + 14) { if (!document.activeElement?.closest(".site-header")) header.classList.add("is-tucked"); turnY = y; }
  }
  let stirred = -1e9;
  const put = (q, t) => { if (q.at !== t) q.el.style.transform = q.at = t; };
  function stir() { // someone is here: loops run, and pause again after a quiet while
    if (performance.now() - stirred < 800) return;
    stirred = performance.now();
    if (root.classList.contains("is-still")) root.classList.remove("is-still");
    clearTimeout(still);
    still = setTimeout(() => root.classList.add("is-still"), 22000);
  }

  /* ---------- measuring ---------- */
  let measureTimer = 0;
  function measure() {
    S.W = innerWidth; S.H = innerHeight; nowY = scrollY;
    root.classList.remove("skips");
    layWall();
    for (const d of drivers) d.measure?.();
    for (const d of drivers) if (d !== gallery) d.measure?.(); // the gallery changes where later sections start
    S.max = Math.max(1, root.scrollHeight - S.H);
    if (toon) toon.measure();
    // phones: sections far from the screen are not laid out or painted at all. Their exact heights are
    // written down first, so nothing jumps and every measured position stays right.
    if (S.W < 900) {
      const sizes = far.map((el) => { const c = getComputedStyle(el); return el.getBoundingClientRect().height - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom) - parseFloat(c.borderTopWidth) - parseFloat(c.borderBottomWidth); });
      far.forEach((el, i) => el.style.setProperty("--h", `${sizes[i]}px`));
      root.classList.add("skips");
    }
    kick();
  }
  const far = all("main > section, .ribbons").filter((el) => el.id !== "hero" && el.id !== "player");
  function remeasure() { clearTimeout(measureTimer); measureTimer = setTimeout(measure, 120); }

  function setMotion(want) {
    root.classList.toggle("motion", want);
    try { localStorage.setItem("motion", want ? "on" : "off"); } catch (e) {}
    label();
    if (!want) {
      all("[data-split], .reveal, .poster-tile").forEach((el) => el.classList.add("is-in"));
      all(".ribbon-track").forEach((el) => { el.style.transform = ""; });
      S.px = S.py = S.mx = S.my = 0;
    }
    const at = scene; // the page gets shorter or longer: stay in the same section
    measure();
    if (at !== "contact") $(at)?.scrollIntoView({ behavior: "instant" });
    if (at === "contact") $("motionToggle")?.scrollIntoView({ behavior: "instant", block: "end" });
  }
  const toggle = $("motionToggle");
  function label() { if (toggle) { toggle.setAttribute("aria-checked", on()); toggle.querySelector("b").textContent = on() ? "on" : "off"; } }
  toggle?.addEventListener("click", () => setMotion(!on()));

  window.Motion = { on, kick, spotlight, morph, moveNav, filterWall, remeasure, set: setMotion, _state: () => ({ S, scene, live: drivers.map((d) => d.live), running: !!raf, pinned: root.classList.contains("pin-work") }) };

  /* ---------- go ---------- */
  label();
  measure();
  if (toon) toon.start();
  watch(".reveal, .poster-tile");
  stir();
  addEventListener("scroll", () => { nowY = scrollY; stir(); kick(); }, { passive: true }); // read here, before anything in this frame has changed the page, so it costs nothing
  let lastW = innerWidth;
  addEventListener("resize", () => { // phones fire this when the address bar slides: only a real change counts
    if (innerWidth === lastW && S.W < 900 && Math.abs(innerHeight - S.H) < 140) return;
    lastW = innerWidth;
    remeasure(); clearTimeout(resizeProps); resizeProps = setTimeout(buildProps, 160);
  }, { passive: true });
  let resizeProps = 0;
  document.fonts?.ready.then(remeasure);
  const afterLoad = () => { ready = true; buildProps(); remeasure(); }; // decoration never competes with the first paint
  if (document.readyState === "complete") afterLoad(); else addEventListener("load", afterLoad, { once: true });
})();
