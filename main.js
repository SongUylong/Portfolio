/* Page behaviour: navigation, clock, the detail sheet and poster viewer, theme.
   Everything that only moves lives in motion.js; this file calls it through Motion. */
(() => {
  const $ = (id) => document.getElementById(id);
  const Motion = window.Motion;
  const calm = () => !Motion.on();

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
    // highlight the current section in the desktop nav and the phone dock
    const navLinks = Array.from(document.querySelectorAll(".site-nav a, .dock a"));
    const ids = [...new Set(navLinks.map((l) => l.getAttribute("href")))];
    const sections = ["#hero", "#player", ...ids].map((id) => document.querySelector(id)).filter(Boolean);
    if (sections.length) {
      const navObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const id = `#${entry.target.id}`;
            if (id === "#hero" || id === "#player") Motion.moveNav(null);
            navLinks.forEach((link) => {
              const active = link.getAttribute("href") === id;
              link.classList.toggle("is-active", active);
              if (active) { link.setAttribute("aria-current", "true"); Motion.moveNav(link); } else link.removeAttribute("aria-current");
            });
          });
        },
        { threshold: 0, rootMargin: "-45% 0px -50% 0px" }
      );
      sections.forEach((section) => navObserver.observe(section));
      addEventListener("resize", () => navLinks.filter((l) => l.classList.contains("is-active")).forEach(Motion.moveNav), { passive: true });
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

    let origin = null; // the picture on the page that the open viewer grew out of

    function open(id, from) {
      const tpl = document.getElementById(id);
      if (!tpl) return;
      const frag = tpl.content.cloneNode(true);
      grow(from, () => {
        show(frag, 0, false, null, from);
        sheet.classList.toggle("is-cv", id === "cv-view");
      });
    }

    // The clicked picture travels into the viewer, and back on close, where the browser can do it.
    const visible = (el) => { const r = el?.getBoundingClientRect(); return !!r && r.width > 0 && r.bottom > 60 && r.top < innerHeight - 20 && r.right > 0 && r.left < innerWidth; };
    const slide = () => { const g = content.querySelector(".sheet-gallery"); return g ? g.children[Math.round(g.scrollLeft / Math.max(1, g.clientWidth))] : null; };
    function grow(from, change) {
      origin = from || null;
      if (calm() || !document.startViewTransition || !visible(from)) { sheet.classList.remove("is-swap"); change(); return; }
      sheet.classList.add("is-swap");
      from.style.viewTransitionName = "shot";
      let to = null;
      document.startViewTransition(() => {
        from.style.viewTransitionName = "";
        change();
        to = slide();
        if (to) to.style.viewTransitionName = "shot";
      }).finished.finally(() => { from.style.viewTransitionName = ""; if (to) to.style.viewTransitionName = ""; });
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
      const from = tile.querySelector("img");
      grow(from, () => {
        sheet.classList.remove("is-cv");
        show(frag, start, true, (i) => {
          body.querySelector(".badge").textContent = tiles[i].dataset.org;
          body.querySelector(".sheet-title").textContent = tiles[i].dataset.title;
          origin = tiles[i].querySelector("img");
        }, from);
      });
    }

    function show(frag, start, poster, onSlide, from) {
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
            b.addEventListener("click", () => gallery.scrollBy({ left: dir * gallery.clientWidth, behavior: calm() ? "auto" : "smooth" }));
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
      content.scrollTop = 0;
      const g = content.querySelector(".sheet-gallery");
      if (g) {
        g.scrollLeft = start * g.clientWidth; // reading the width lays the sheet out, so the jump holds
        if (g._sync) g._sync(); else if (onSlide) onSlide(0);
        // show the picture we already have until the full one is decoded
        const first = g.children[start];
        if (from?.currentSrc && first) {
          const full = first.src, big = new Image();
          first.src = from.currentSrc;
          big.src = full;
          big.decode().then(() => { first.src = full; }, () => { first.src = full; });
        }
      }
      sheet.getBoundingClientRect(); // start the opening from the closed state
      sheet.classList.add("is-open");
      sheet.querySelector(".sheet-close").focus({ preventScroll: true });
    }

    function close() {
      if (sheet.hidden) return;
      const shot = slide(), home = origin;
      const done = () => { sheet.hidden = true; content.replaceChildren(); };
      document.documentElement.classList.remove("sheet-lock");
      if (!calm() && document.startViewTransition && shot && visible(home)) {
        shot.style.viewTransitionName = "shot";
        document.startViewTransition(() => {
          sheet.classList.remove("is-open"); done();
          home.style.viewTransitionName = "shot";
        }).finished.finally(() => { home.style.viewTransitionName = ""; });
      } else {
        sheet.classList.remove("is-open");
        closeTimer = setTimeout(done, calm() ? 0 : 320);
      }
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
        Motion.filterWall((t) => f === "all" || t.dataset.org === f);
        return;
      }
      const card = ev.target.closest("[data-detail]");
      // links inside a card keep working as links
      if (!card || (ev.target.closest("a") && !ev.target.closest(".more-btn"))) return;
      ev.preventDefault();
      open(card.dataset.detail, card.querySelector(".thumb img"));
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

  // Suit or club jersey. toon.js plays the cloud, the change and the dusting off.
  (function initOutfit() {
    const btn = $("outfitToggle"), toon = window.Toon;
    if (!btn) return;
    if (!toon) { btn.hidden = true; return; }
    const label = (name) => {
      btn.classList.toggle("is-kit", name === "kit");
      btn.setAttribute("aria-label", name === "kit" ? "Change outfit: back to the suit" : "Change outfit: put on the Paragon.U jersey");
    };
    label(toon.outfit);
    toon.onWear(label);
    btn.addEventListener("click", () => {
      const next = toon.outfit === "kit" ? "suit" : "kit";
      if (!toon.wear(next)) return; // still inside the cloud
      try { localStorage.setItem("outfit", next); } catch (e) {}
      label(next);
      btn.classList.remove("is-magic"); void btn.offsetWidth; btn.classList.add("is-magic");
      Motion.spotlight(5600);
    });
  })();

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
      Motion.kick();
    };
    apply(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    btn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      if (window.Toon) setTimeout(() => Toon.play("dazzle"), next === "light" ? 250 : 0);
      if (!document.startViewTransition || calm()) return apply(next);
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

  initUI();
})();
