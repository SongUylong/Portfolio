(() => {
  // Scroll position sets a target progress; a damped rAF loop eases toward it, then stops
  // (no work while the page is still). The cartoon itself lives in toon.js.
  const DAMPING = 6;

  const $ = (id) => document.getElementById(id);
  const toon = window.Toon || null;
  const scrollBeam = $("scrollBeam");
  const marquee = $("marqueeTrack");
  const marquee2 = $("marqueeTrack2");
  const dim = $("contentDim");

  let target = 0, current = 0, rafId = null, lastTs = 0, lastKey = "";
  // scroll speed (0..1): wind in the hair and drawstrings
  let gust = 0;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  function render(p) {
    const key = p.toFixed(4) + gust.toFixed(3);
    if (key === lastKey) return;
    lastKey = key;
    if (toon) toon.scroll(p, gust);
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
  // the cartoon: blinks, gaze and click reactions always; idle gestures and breathing only
  // without Reduce Motion (see toon.js)
  if (toon) toon.start();
  if (!reduceMotion) {
    const title = document.querySelector(".hero-title");
    if (title) scramble(title);
  }
})();
