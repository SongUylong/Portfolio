/* The portfolio figure: a drawn, rigged character on one small canvas.
   Shapes are vectors (hair and hands traced by _src/build_rig.py into rig.js, the
   rest drawn here in the same 1024x1536 art space). A set of springs drives a
   skeleton, face and cloth, so any pose can flow into any other and be interrupted.

   Battery: full frame rate only while something really moves, half rate while he
   idles, and no frames at all once nobody has touched the page for a while (timers
   still wake him for a blink or a small act). */
(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $("figure");
  const RIG = window.TOON_RIG;
  if (!canvas || !RIG) return;
  const ctx = canvas.getContext("2d");
  const root = document.documentElement;
  const calm = () => !root.classList.contains("motion"); // Reduce Motion: poses and blinks stay, sway goes
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const RAD = Math.PI / 180;

  /* ---------- colours ---------- */
  const NAVY = "#232849", FOLD = "#1b1d36", DARK = "#16172a", BLUE = "#1778f8", ORANGE = "#fb8404";
  const SKIN = "#fdc18c", SHADE = "#ea8e60", INK = "#0c0d18";

  /* ---------- paths: SVG-style strings, parsed once, warped point by point ---------- */
  function parse(d) {
    const tok = d.match(/[MLCQZ]|-?\d+\.?\d*/g), out = [];
    let i = 0, x = 0, y = 0, c = "";
    const n = () => +tok[i++];
    while (i < tok.length) {
      if (/[A-Z]/.test(tok[i])) c = tok[i++];
      if (c === "Z") { out.push([3]); continue; }
      if (c === "M") { x = n(); y = n(); out.push([0, x, y]); c = "L"; }
      else if (c === "L") { x = n(); y = n(); out.push([1, x, y]); }
      else if (c === "Q") {
        const a = n(), b = n(), X = n(), Y = n();
        out.push([2, x + (a - x) * 2 / 3, y + (b - y) * 2 / 3, X + (a - X) * 2 / 3, Y + (b - Y) * 2 / 3, X, Y]); x = X; y = Y;
      } else { const s = [2, n(), n(), n(), n(), n(), n()]; out.push(s); x = s[5]; y = s[6]; }
    }
    return out;
  }
  // warps write their result here, so a frame allocates nothing
  let wx = 0, wy = 0;
  const same = (x, y) => { wx = x; wy = y; };
  function add(path, warp = same) {
    for (const s of path) {
      if (s[0] === 3) { ctx.closePath(); continue; }
      if (s[0] === 0) { warp(s[1], s[2]); ctx.moveTo(wx, wy); }
      else if (s[0] === 1) { warp(s[1], s[2]); ctx.lineTo(wx, wy); }
      else {
        warp(s[1], s[2]); const a = wx, b = wy;
        warp(s[3], s[4]); const c = wx, d = wy;
        warp(s[5], s[6]); ctx.bezierCurveTo(a, b, c, d, wx, wy);
      }
    }
  }
  function fill(path, color, warp) { ctx.beginPath(); add(path, warp); ctx.fillStyle = color; ctx.fill(); }
  function line(path, color, width, warp) {
    ctx.beginPath(); add(path, warp); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }
  function traced(layers, warp) { // rig.js paths: [x, y, then six numbers per curve]
    for (const [color, paths] of layers) {
      ctx.beginPath();
      for (const p of paths) {
        warp(p[0], p[1]); ctx.moveTo(wx, wy);
        for (let i = 2; i < p.length; i += 6) {
          warp(p[i], p[i + 1]); const a = wx, b = wy;
          warp(p[i + 2], p[i + 3]); const c = wx, d = wy;
          warp(p[i + 4], p[i + 5]); ctx.bezierCurveTo(a, b, c, d, wx, wy);
        }
        ctx.closePath();
      }
      ctx.fillStyle = color; ctx.fill("evenodd");
    }
  }

  // Mirror a path across the figure's centre line.
  const mirror = (path, cx = 512) => path.map((s) => s.map((v, i) => (i && i % 2 ? 2 * cx - v : v)));

  const A = {
    legs: parse("M316 1236 L340 1536 L478 1536 L511 1300 L536 1536 L678 1536 L706 1236Z"),
    legsIn: parse("M326 1236 L350 1536 L476 1536 L511 1300 L538 1536 L668 1536 L696 1236Z"),
    creases: parse("M407 1300 L397 1536 M620 1300 L626 1536 M513 1180 L511 1300"),
    crotch: parse("M511 1298 C 480 1316 458 1336 438 1360 C 466 1354 492 1338 508 1318Z"),
    neck: parse("M449 396 L449 482 C 452 500 482 526 513 548 C 545 526 574 500 576 482 L576 396Z"),
    shirt: parse("M447 484 C 456 504 484 526 512 544 C 541 526 568 506 577 484 L584 508 L560 720 L513 880 L468 720 L440 508Z"),
    shirtShade: parse("M452 566 L458 574 L471 640 L486 708 L482 730 L466 650Z M572 566 L567 596 L556 660 L546 716 L543 706 L556 640Z M489 574 L502 594 L500 604 L488 584 L471 602 L468 602Z M537 574 L524 594 L526 604 L538 584 L553 602 L556 602Z M506 550 L512 543 L520 550Z"),
    collar: parse("M442 505 L447 484 C 462 508 490 530 512 543 L490 572 L469 601 L450 560Z M582 505 L577 484 C 562 508 536 530 512 543 L535 571 L555 601 L575 560Z"),
    knot: parse("M507 548 L517 548 L535 571 L524 599 L501 599 L490 571Z"),
    knotD: parse("M517 548 L535 571 L524 599 L520 597 L529 570 L513 549Z"),
    blade: parse("M501 598 L524 598 C 533 640 540 690 544 727 L513 873 L481 724 C 484 690 490 640 501 598Z"),
    bladeD: parse("M520 598 L524 598 C 533 640 540 690 544 727 L513 873 L508 847 C 525 800 538 765 537 745 C 537 690 530 640 520 598Z"),
    bladeK: parse("M510 600 L516 600 L516 629 Q513 635 510 629Z M501 597 L524 597 L525 602 L500 602Z"),
    jacket: parse("M447 484 C 440 496 424 514 407 525 L299 575 C 288 588 284 610 285 640 L312 756 L332 850 C 340 890 348 912 353 936 C 346 980 338 1012 330 1060 L302 1238 C 372 1264 440 1270 468 1256 C 492 1235 505 1170 513 1112 C 520 1170 535 1235 556 1256 C 585 1270 652 1264 722 1238 L694 1060 C 686 1012 678 980 671 936 C 676 912 684 890 692 850 L712 756 L739 640 C 740 610 736 588 725 575 L617 525 C 600 514 584 496 577 484 L582 505 L575 560 L549 712 L513 876 L480 718 L450 560 L442 505Z"),
    hem: parse("M302 1232 C 372 1258 440 1264 466 1250 C 490 1230 505 1168 513 1108 C 520 1168 536 1230 558 1250 C 585 1264 652 1258 722 1232 L718 1246 C 650 1272 585 1284 555 1276 C 530 1262 517 1200 513 1158 C 508 1200 491 1264 465 1277 C 435 1284 370 1272 304 1247Z"),
    lapels: parse("M370 632 L374 630 C 402 692 452 792 510 884 L507 893 C 452 802 398 702 370 638Z M654 632 L650 631 C 620 704 560 800 512 890 L517 899 C 570 800 622 712 654 638Z M372 588 L371 594 L398 609 L405 604Z M652 588 L653 594 L626 609 L620 604Z"),
    seams: parse("M404 604 L450 561 M620 604 L575 561 M510 892 C 498 930 497 1000 502 1060 C 505 1085 509 1100 512 1114 M407 527 L391 556 M617 527 C 626 546 638 564 649 580"),
    glintL: parse("M405 526 C 398 538 393 548 388 560 C 396 550 402 540 410 528Z M371 631 L400 609 L402 611 L372 633Z"),
    glintR: parse("M616 526 C 622 536 627 545 633 555 C 624 547 618 538 611 528Z"),
    folds: parse("M352 916 C 384 945 414 961 441 970 C 414 973 388 967 377 958Z M672 916 C 640 945 612 961 587 969 C 614 973 636 967 647 958Z"),
    flaps: parse("M330 1019 L424 1029 L418 1068 Q416 1078 404 1078 L326 1070 M694 1019 L600 1029 L607 1070 Q609 1079 620 1079 L700 1070"),
    chestL: parse("M286 581 L408 524 L432 600 L420 760 L336 850 L322 790 L306 700 L296 650 L286 612Z"),
    seamL: parse("M280 596 C 292 636 304 696 312 756 L331 846"),
    pocket: parse("M612 727 L689 721 L689 735 C 664 738 638 734 612 727Z"),
    square: parse("M616 727 L638 699 L650 714 L665 698 L683 722Z"),
    squareD: parse("M649 715 L651 713 L661 724 L656 725Z"),
    face: parse("M400 200 L407 330 C 412 372 426 402 449 426 C 470 446 492 460 514 460 C 537 460 556 446 577 426 C 602 402 614 372 619 330 L626 200 C 600 130 430 130 400 200Z"),
    ear: parse("M410 296 C 400 284 380 284 377 304 C 377 324 390 346 400 359 C 405 366 411 367 417 365 L416 310Z"),
    earIn: parse("M384 316 C 381 300 386 293 394 300 C 388 303 386 308 385 316Z M397 312 C 390 322 391 335 400 341 L412 348 L408 330Z"),
    brow: parse("M405 277 C 416 268 434 258 452 256.5 C 470 256 484 259 491 265 L493.5 274 C 482 271.5 466 270 450 271 C 434 272.5 420 274 405 277Z"),
    lens: parse("M498.5 308 C 498.5 328 480.5 344.4 458.3 344.4 C 436 344.4 418 328 418 308 C 418 288 436 271.6 458.3 271.6 C 480.5 271.6 498.5 288 498.5 308Z"),
    bridge: parse("M498 297 C 504 290 522 290 528 297"),
    temple: parse("M419 295 L401 290 L402 295 L418 300Z"),
    pad: parse("M495 306 C 490 306 494 311 491 312 C 490 316 493 318 494 317 C 497 313 497 309 495 306Z"),
    noseShade: parse("M493 363 C 500 360 506 362 513 362 C 520 362 527 360 536 363 C 530 366 525 367 521 370 C 517 372.5 510 372.5 506 370 C 502 367 498 366 493 363Z"),
    noseWing: parse("M490 344 C 485 350 485 360 492 364 M538 344 C 543 350 543 360 536 364"),
    nostril: parse("M495 361.5 C 499 360 503 361 506 364 M522 364 C 525 361 529 360 533 361.5"),
  };
  A.chestR = mirror(A.chestL); A.seamR = mirror(A.seamL);
  A.earR = mirror(A.ear, 513); A.earInR = mirror(A.earIn, 513);
  A.browR = mirror(A.brow, 513); A.lensR = mirror(A.lens, 513.2);
  A.templeR = mirror(A.temple, 513); A.padR = mirror(A.pad, 513);

  /* ---------- poses, measured on the illustrated originals ---------- */
  const SL = { x: 303, y: 628 }, SR = { x: 721, y: 628 }; // shoulders
  // [elbow x, y, sleeve end x, y, hand shape, hand direction, drawn mirrored]
  const L = {
    rest: [262, 950, 250, 1236, "rest", 90],
    wave: [133, 812, 211, 575, "open", -71],
    chin: [328, 890, 458, 634, "chin", -64],
    thumb: [195, 862, 306, 699, "thumb", -42],
    heart: [245, 906, 424, 784, "flat", -34],
    touch: [282, 806, 388, 536, "touch", -61],
    cross: [301, 902, 566, 838, "tuck", -10],
    palm: [334, 915, 191, 868, "palm", 200, true],
    idea: [205, 862, 262, 640, "point", -72, true],
    cheer: [150, 760, 170, 500, "open", -84],
  };
  const flip = (p, shape = p[4]) => [1024 - p[0], p[1], 1024 - p[2], p[3], shape, 180 - p[5], !p[6]];
  const R = {
    rest: flip(L.rest), wave: flip(L.wave), thumb: flip(L.thumb), cheer: flip(L.cheer), heart: flip(L.heart),
    palm: [690, 915, 833, 868, "palm", -20],
    point: [707, 880, 819, 726, "point", -47],
    cross: [722, 900, 424, 852, "arm", -148],
    under: [714, 928, 470, 945, "tuck", 190, true],
  };
  function bones(S, p, out) {
    const [ex, ey, hx, hy, shape, dir, mir] = p;
    const u = Math.atan2(ey - S.y, ex - S.x) / RAD, f = Math.atan2(hy - ey, hx - ex) / RAD;
    let rel = f - u; // the elbow bends one way only: keep the angle on that side, never the short way round
    const lo = out ? -300 : -60;
    while (rel < lo) rel += 360;
    while (rel >= lo + 360) rel -= 360;
    let h = dir - f;
    while (h > 180) h -= 360;
    while (h < -180) h += 360;
    return { u, ul: Math.hypot(ex - S.x, ey - S.y), f: rel, fl: Math.hypot(hx - ex, hy - ey), h, shape, mir: !!mir };
  }
  for (const k in L) L[k] = bones(SL, L[k], k !== "palm");
  for (const k in R) R[k] = bones(SR, R[k], k === "palm" || k === "point");

  const MOUTH = { // half width, corner y, lip top, opening top, opening bottom, lip bottom, teeth, tongue, skew
    soft: [41, 385, 383, 393, 394, 408.5, 0, 0, 0],
    grin: [50, 380, 381.5, 388.5, 411, 424, 1, 0, 0],
    laugh: [47, 379, 374, 381, 428, 438, 0.32, 1, 0],
    smirk: [40, 386, 384, 393, 394, 407, 0, 0, 5],
    talk: [38, 384, 379, 386, 408, 420, 0.45, 0.5, 0],
    oh: [19, 392, 379, 385, 409, 418, 0, 0.4, 0],
  };
  const SCENES = {
    hero: { l: "rest", r: "rest", mouth: "soft" },
    experience: { l: "cross", r: "cross", mouth: "grin", brow: 2 },
    skills: { l: "chin", r: "under", mouth: "smirk", roll: -6, yaw: 0.45, gx: 0.75, gy: -0.75, brow: 3, browR: 5 },
    work: { l: "rest", r: "palm", mouth: "grin", roll: 2.5, yaw: 0.35, gx: 0.6, gy: 0.1, brow: 3 },
    posters: { l: "rest", r: "point", mouth: "talk", roll: -4, yaw: 0.6, gx: 0.85, gy: -0.1, brow: 5 },
    highlights: { l: "thumb", r: "rest", mouth: "grin", roll: 2, brow: 3 },
    education: { l: "heart", r: "rest", mouth: "soft", roll: -2, happy: 0.15, cap: 1 },
    contact: { l: "wave", r: "rest", mouth: "grin", brow: 4, wave: 1 },
  };
  // Small acts while a pose is held: [milliseconds, what changes meanwhile]
  const ACTS = {
    look: [[700, { yaw: -0.9, gx: -1, brow: 3 }], [800, { yaw: 0.9, gx: 1, brow: 3 }], [200, {}]],
    glasses: [[420, { l: "touch", pitch: 0.5 }], [520, { l: "touch", pitch: -0.25, brow: 5, eye: 1.08 }], [260, { brow: 5, mouth: "smirk" }]],
    shrug: [[900, { l: "palm", r: "palm", brow: 9, mouth: "smirk", roll: 5, shrug: 1 }], [150, {}]],
    groove: [[260, { lean: 0.5, roll: 6, hopv: 260, mouth: "grin" }], [260, { lean: -0.5, roll: -6, hopv: 260, mouth: "grin" }],
      [260, { lean: 0.5, roll: 6, hopv: 260, mouth: "grin", happy: 1 }], [260, { lean: -0.5, roll: -6, hopv: 260, mouth: "grin", happy: 1 }], [200, { mouth: "grin" }]],
    hello: [[1650, { l: "wave", wave: 1, mouth: "grin", brow: 5, roll: 3 }], [250, { mouth: "grin" }]],
    laugh: [[1100, { mouth: "laugh", happy: 1, pitch: -0.5, shake: 1, brow: 4 }], [350, { mouth: "grin" }]],
    cheer: [[170, { pitch: 0.4, squash: 0.03 }], [900, { l: "cheer", r: "cheer", mouth: "laugh", happy: 1, hopv: 760, wave: 0.6, brow: 6 }], [300, { mouth: "grin" }]],
    nod: [[190, { pitch: 0.8 }], [190, { pitch: -0.4 }], [190, { pitch: 0.7 }], [160, {}]],
    wink: [[520, { wink: 1, mouth: "grin", roll: 5, browR: -5 }], [150, { mouth: "grin" }]],
    idea: [[260, { gy: -1, brow: 8, eye: 1.12, mouth: "oh" }], [1300, { l: "idea", r: "rest", mouth: "laugh", brow: 8, eye: 1.1, yaw: -0.2, gx: 0, gy: 0, hopv: 420, spark: 1 }], [200, { mouth: "grin" }]],
    ponder: [[900, { yaw: -0.5, gx: -0.8, gy: -0.6, roll: 5 }], [700, { yaw: 0.3, gx: 0.4, gy: 0.5 }], [150, {}]],
    offer: [[360, { rf: -16, brow: 6 }], [360, { rf: 6 }], [700, { yaw: -0.1, gx: 0, gy: 0, brow: 5 }], [100, {}]],
    jab: [[170, { rl: 26, brow: 7 }], [170, { rl: -6 }], [170, { rl: 26, brow: 7 }], [600, { yaw: 0, gx: 0, gy: 0, mouth: "grin" }], [100, {}]],
    double: [[1100, { r: "thumb", mouth: "laugh", happy: 1, hopv: 420, brow: 5 }], [150, {}]],
    pump: [[190, { lf: -9, hopv: 200 }], [190, { lf: 4 }], [190, { lf: -9, hopv: 200 }], [150, {}]],
    pat: [[180, { lf: 9 }], [180, { lf: -2 }], [180, { lf: 9 }], [150, {}]],
    bow: [[800, { pitch: 1.3, lean: -0.15, happy: 1, dip: 1 }], [200, {}]],
    both: [[1500, { r: "wave", wave: 1, mouth: "laugh", happy: 1, hopv: 380 }], [200, {}]],
    whoa: [[420, { brow: 9, eye: 1.15, mouth: "oh" }], [120, {}]],
    dazzle: [[520, { happy: 0.9, eye: 0.5, pitch: 0.4, roll: -4, mouth: "smirk" }], [250, { brow: 5, mouth: "grin" }]],
  };
  const IDLE = {
    hero: ["look", "glasses", "groove", "shrug", "wink", "hello"], experience: ["nod", "look", "wink", "laugh"],
    skills: ["ponder", "idea", "nod"], work: ["offer", "nod", "wink"], posters: ["jab", "nod", "laugh"],
    highlights: ["wink", "double", "pump"], education: ["pat", "bow", "nod"], contact: ["hello", "both", "laugh"],
  };

  /* ---------- springs ---------- */
  // name: [rest value, stiffness (rad/s), damping ratio]
  const SPEC = {
    lu: [0, 7.5, 0.8], lul: [1, 8, 0.9], lf: [0, 7.2, 0.78], lfl: [1, 8, 0.9], lh: [0, 9, 0.7],
    ru: [0, 7.5, 0.8], rul: [1, 8, 0.9], rf: [0, 7.2, 0.78], rfl: [1, 8, 0.9], rh: [0, 9, 0.7],
    roll: [0, 8, 0.6], yaw: [0, 8, 0.75], pitch: [0, 10, 0.62], lean: [0, 6, 0.55], shrug: [0, 10, 0.6], dip: [0, 7, 0.9],
    hop: [0, 15, 0.42], squash: [0, 17, 0.4], hairX: [0, 11, 0.24], hairY: [0, 13, 0.25], tie: [0, 9, 0.2],
    gx: [0, 20, 0.95], gy: [0, 20, 0.95], brow: [0, 15, 0.6], browR: [0, 15, 0.6], eye: [1, 18, 0.75], happy: [0, 17, 0.9], wink: [0, 24, 0.95],
    m0: [41, 15, 0.7], m1: [385, 15, 0.7], m2: [383, 15, 0.7], m3: [393, 15, 0.7], m4: [394, 15, 0.62], m5: [408, 15, 0.62],
    m6: [0, 16, 1], m7: [0, 16, 1], m8: [0, 14, 0.8], wave: [0, 7, 1], shake: [0, 9, 1], cap: [0, 9, 0.55], spark: [0, 9, 0.8],
    popL: [1, 20, 0.45], popR: [1, 20, 0.45],
  };
  const v = {}, vel = {}, to = {}, KEYS = Object.keys(SPEC);
  for (const k of KEYS) { v[k] = to[k] = SPEC[k][0]; vel[k] = 0; }
  function stepSprings(dt) {
    let energy = 0;
    const n = Math.ceil(dt / 0.009), h = dt / n;
    for (const k of KEYS) {
      const w = SPEC[k][1], z = SPEC[k][2];
      if (v[k] === to[k] && vel[k] === 0) continue;
      let x = v[k], s = vel[k];
      for (let i = 0; i < n; i++) { s += (w * w * (to[k] - x) - 2 * z * w * s) * h; x += s * h; }
      const scale = UNIT[k] || 1;
      if (Math.abs(to[k] - x) < 0.0008 * scale && Math.abs(s) < 0.006 * scale) { x = to[k]; s = 0; }
      else energy = Math.max(energy, (Math.abs(s) + Math.abs(to[k] - x)) / scale);
      v[k] = x; vel[k] = s;
    }
    return energy;
  }
  // how big "one unit" is for each spring, to judge when it has settled
  const UNIT = { lu: 60, lf: 60, lh: 30, lul: 200, lfl: 200, ru: 60, rf: 60, rh: 30, rul: 200, rfl: 200, roll: 10, hop: 60, brow: 8, browR: 8, m0: 20, m1: 20, m2: 20, m3: 20, m4: 20, m5: 20, m8: 6, tie: 6, hairX: 2, hairY: 2 };

  /* ---------- what he is doing ---------- */
  let section = "hero", base = SCENES.hero, over = null, actTimer = 0, idleTimer = 0, blinkTimer = 0;
  let handL = L.rest, handR = R.rest, nextL = null, nextR = null, started = false, clicks = 0;
  let pointerAt = -1e9, pointerX = 0, pointerY = 0, touchedAt = 0, blinkAt = -1e9, blinks = 1, wind = 0, now = 0, alive = 0;
  const listeners = new Set();

  function aim() {
    const s = over ? { ...base, ...over } : base;
    const l = L[s.l], r = R[s.r];
    to.lu = l.u; to.lul = l.ul; to.lf = l.f + (s.lf || 0); to.lfl = l.fl; to.lh = l.h;
    to.ru = r.u; to.rul = r.ul; to.rf = r.f + (s.rf || 0); to.rfl = r.fl + (s.rl || 0); to.rh = r.h;
    nextL = l.shape === handL.shape && l.mir === handL.mir ? null : l;
    nextR = r.shape === handR.shape && r.mir === handR.mir ? null : r;
    if (!nextL) handL = l;
    if (!nextR) handR = r;
    to.roll = s.roll || 0; to.pitch = s.pitch || 0; to.shrug = s.shrug || 0; to.dip = s.dip || 0;
    to.brow = s.brow || 0; to.browR = s.browR || 0; to.eye = s.eye || 1; to.happy = s.happy || 0; to.wink = s.wink || 0;
    to.wave = s.wave || 0; to.shake = s.shake || 0; to.cap = s.cap || 0; to.spark = s.spark || 0; to.squash = s.squash || 0;
    const m = MOUTH[s.mouth || "soft"];
    for (let i = 0; i < 9; i++) to["m" + i] = m[i];
    if (s.hopv && !calm() && over && !over.hopped) { vel.hop += s.hopv; over.hopped = true; }
    look(s);
  }
  // Head and eyes: follow the pointer when it moved lately, otherwise do what the pose says.
  function look(s = over ? { ...base, ...over } : base) {
    const fresh = clamp(1 - (now - pointerAt - 2200) / 900) * (over && over.gx !== undefined ? 0.25 : 1) * (calm() ? 0 : 1);
    to.gx = lerp(s.gx || 0, pointerX, fresh);
    to.gy = lerp(s.gy || 0, pointerY, fresh);
    to.yaw = lerp(s.yaw || 0, pointerX * 0.95, fresh * 0.8);
    to.pitch = (s.pitch || 0) + pointerY * 0.45 * fresh;
    to.lean = (s.lean || 0) + pointerX * 0.1 * fresh + wind * 0.7;
  }

  function act(name, force) {
    const steps = ACTS[name];
    if (!steps || (over && !force)) return false;
    clearTimeout(actTimer);
    let i = 0;
    const next = () => {
      if (i >= steps.length) { over = null; aim(); planIdle(); wake(); return; }
      const [ms, change] = steps[i++];
      over = { ...change };
      aim(); wake();
      actTimer = setTimeout(next, ms);
    };
    next();
    return true;
  }
  function planIdle() {
    clearTimeout(idleTimer);
    if (!started) return;
    // the longer nobody touches the page, the rarer the acts
    const quiet = clamp((performance.now() - touchedAt) / 60000);
    idleTimer = setTimeout(() => {
      if (!document.hidden && !over && onScreen()) act(pick(IDLE[section]));
      else planIdle();
    }, lerp(2600, 9000, quiet) + Math.random() * lerp(2600, 9000, quiet));
  }
  function planBlink() {
    clearTimeout(blinkTimer);
    blinkTimer = setTimeout(() => {
      if (!document.hidden && onScreen()) { blinkAt = performance.now(); blinks = Math.random() < 0.2 ? 2 : 1; wake(); }
      planBlink();
    }, 1800 + Math.random() * 3400);
  }
  const small = () => innerWidth < 900;
  const onScreen = () => !small() || section === "hero" || section === "contact";

  /* ---------- drawing ---------- */
  let br = 0, T = 0;
  const body = (x, y) => { // bend from the hips, breathe in the chest
    const w = clamp((1240 - y) / 640, 0, 1.2), k = w * w * (3 - 2 * Math.min(1, w));
    const chest = clamp(1 - Math.abs(y - 760) / 260);
    wx = x + v.lean * k * 62 + (x - 512) * br * 0.011 * chest;
    wy = y - br * 3 * k + Math.abs(v.lean) * k * 5 + v.dip * k * 26 - v.shrug * 10 * clamp((900 - y) / 300);
  };
  const inner = (x, y) => body(512 + (x - 512) * 0.966, y + 7); // the cloth inside the rim light
  const tieWarp = (x, y) => {
    const a = (v.tie + v.lean * 2) * RAD * clamp((y - 590) / 60), dx = x - 513, dy = y - 590;
    body(513 + dx * Math.cos(a) - dy * Math.sin(a), 590 + dx * Math.sin(a) + dy * Math.cos(a));
  };

  function capsule(ax, ay, bx, by, ra, rb) { // always wound the same way, so overlapping parts merge
    const d = Math.atan2(by - ay, bx - ax), nx = -Math.sin(d), ny = Math.cos(d);
    ctx.moveTo(ax + nx * ra, ay + ny * ra); ctx.lineTo(ax - nx * ra, ay - ny * ra);
    ctx.lineTo(bx - nx * rb, by - ny * rb); ctx.lineTo(bx + nx * rb, by + ny * rb); ctx.closePath();
  }
  function disc(x, y, r) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); }
  const RIM_X = 9, RIM_Y = 6;
  function upper(S, E, dx, dy, thin, ox, oy) {
    disc(S.x + dx, S.y + dy, 50);
    // a tapered sleeve with a slight muscle curve on the outside
    const ax = S.x + dx, ay = S.y + dy, bx = E.x + dx + ox, by = E.y + dy + oy, d = Math.atan2(by - ay, bx - ax);
    const nx = -Math.sin(d), ny = Math.cos(d), out = S.x < 512 ? 1 : -1, r = 47 - thin, mx = (ax + bx) / 2, my = (ay + by) / 2;
    const b1 = 49 + (out > 0 ? 17 : 0), b2 = 49 + (out > 0 ? 0 : 17);
    ctx.moveTo(ax + nx * 50, ay + ny * 50); ctx.lineTo(ax - nx * 50, ay - ny * 50);
    ctx.quadraticCurveTo(mx - nx * b2, my - ny * b2, bx - nx * r, by - ny * r); ctx.lineTo(bx + nx * r, by + ny * r);
    ctx.quadraticCurveTo(mx + nx * b1, my + ny * b1, ax + nx * 50, ay + ny * 50); ctx.closePath();
    disc(E.x + dx + ox, E.y + dy + oy, 47 - thin);
  }
  function lower(E, W, dx, dy, thin, ox, oy, from = 0) {
    const d = Math.atan2(W.y - E.y, W.x - E.x);
    capsule(E.x + dx + ox + Math.cos(d) * from, E.y + dy + oy + Math.sin(d) * from, W.x + dx + ox, W.y + dy + oy, 47 - thin, 39 - thin * 0.7);
  }
  function leaf(x, y, a, len, w) {
    const c = Math.cos(a), s = Math.sin(a), hx = c * len / 2, hy = s * len / 2;
    ctx.moveTo(x - hx, y - hy);
    ctx.quadraticCurveTo(x - s * w, y + c * w, x + hx, y + hy);
    ctx.quadraticCurveTo(x + s * w * 0.55, y - c * w * 0.55, x - hx, y - hy);
  }

  const joints = { L: null, R: null };
  function solve(side) {
    const left = side === "L", S0 = left ? SL : SR, k = left ? "l" : "r";
    body(S0.x, S0.y);
    const S = { x: wx, y: wy };
    const wob = v.wave * Math.sin(T * 9.5 + (left ? 0 : 1.2));
    const turn = Math.min(1, Math.abs(vel[k + "f"]) / 420); // limbs look shorter mid-swing
    const u = (v[k + "u"] + v.lean * 5 + br * 0.5) * RAD, ul = v[k + "ul"] * (1 - 0.06 * turn);
    const f = u + (v[k + "f"] + wob * (left ? 13 : -13)) * RAD, fl = v[k + "fl"] * (1 - 0.1 * turn);
    const E = { x: S.x + Math.cos(u) * ul, y: S.y + Math.sin(u) * ul };
    const W = { x: E.x + Math.cos(f) * fl, y: E.y + Math.sin(f) * fl };
    const lag = clamp(-vel[k + "f"] * 0.045, -16, 16) - wob * (left ? 4 : -4) - v.wave * Math.cos(T * 9.5 + (left ? 0 : 1.2)) * (left ? 9 : -9);
    joints[side] = { S, E, W, u, f, lag, left, h: f + v[k + "h"] * RAD, pop: v[left ? "popL" : "popR"], hand: left ? handL : handR };
    return joints[side];
  }
  function drawSleeve(j) {
    const s = j.left ? 1 : -1, x = RIM_X * s, y = RIM_Y, { S, E, W } = j;
    const paint = (color, build) => { ctx.beginPath(); build(); ctx.fillStyle = color; ctx.fill(); };
    paint(j.left ? BLUE : ORANGE, () => { upper(S, E, 0, 0, 0, 0, 0); lower(E, W, 0, 0, 0, 0, 0); });
    paint(DARK, () => { upper(S, E, x, y, 0, 0, 0); lower(E, W, x, y, 0, 0, 0); });
    paint(NAVY, () => { upper(S, E, x, y, 4.5, -4 * s, -3.5); lower(E, W, x, y, 4.5, -4 * s, -3.5); });
    // the jacket front runs over the inside of the shoulder
    fill(j.left ? A.chestL : A.chestR, NAVY, inner);
    line(j.left ? A.seamL : A.seamR, FOLD, 2.6, inner);
    if (!j.left) { fill(A.pocket, "#17182c", body); fill(A.square, "#fd8301", body); fill(A.squareD, "#d86101", body); }
    if (Math.cos(j.f - j.u) < 0.45) { // folded arm: the forearm lies on top, with its own edge light
      paint(j.left ? BLUE : ORANGE, () => lower(E, W, 0, 0, 0, 0, 0, 14));
      paint(DARK, () => lower(E, W, x, y, 0, 0, 0, 8));
      paint(NAVY, () => { lower(E, W, x, y, 4.5, -4 * s, -3.5, 4); disc(E.x + x - 4 * s, E.y + y - 3.5, 42.5); });
    }
    // folds gather at the inside of the elbow
    const bend = Math.abs(Math.atan2(Math.sin(j.f - j.u), Math.cos(j.f - j.u))) / Math.PI;
    const mid = Math.atan2(Math.sin(j.u) - Math.sin(j.f), Math.cos(j.u) - Math.cos(j.f)) || 0;
    const a = bend > 0.12 ? mid + Math.PI : j.u + Math.PI / 2;
    const ex = j.E.x + 6 * s, ey = j.E.y + 4;
    const cu = Math.cos(j.u), su = Math.sin(j.u), cf = Math.cos(j.f), sf = Math.sin(j.f);
    ctx.beginPath();
    leaf(ex - cu * 16 + Math.cos(a) * 6, ey - su * 16 + Math.sin(a) * 6, a + 0.25 * s, 62, 13);
    leaf(ex + cf * 16 - Math.cos(a) * 4, ey + sf * 16 - Math.sin(a) * 4, a - 0.2 * s, 66, 12);
    if (bend > 0.2) leaf(ex - cu * 44, ey - su * 44, a + 0.6 * s, 50, 8);
    ctx.fillStyle = FOLD; ctx.fill();
    if (j.hand.shape !== "rest") {
      const side = (j.hand.shape === "open" ? -1 : 1) * s, px = -sf * 19 * side, py = cf * 19 * side;
      ctx.beginPath();
      for (const d of [36, 58, 80]) disc(j.W.x + 6 * s - cf * d + px, j.W.y + 4 - sf * d + py, 8);
      ctx.fillStyle = DARK; ctx.fill();
    }
  }
  function drawHand(j) {
    const s = j.left ? 1 : -1, c = j.f + (j.h - j.f) * 0.55;
    ctx.save();
    ctx.translate(j.W.x + 5 * s, j.W.y + 3);
    ctx.rotate(c);
    ctx.save();
    ctx.translate(24, 0);
    ctx.rotate(j.h - c);
    ctx.scale(j.pop, j.pop * (j.hand.mir ? -1 : 1));
    if (j.hand.shape !== "arm") { ctx.fillStyle = SKIN; ctx.fillRect(-22, -30, 30, 60); }
    const bend = j.lag * RAD * (j.hand.mir ? -1 : 1);
    traced(RIG.hands[j.hand.shape], (x, y) => { // fingers trail behind the wrist
      const d = Math.max(0, x - 30) / 170, a = bend * d;
      const ca = Math.cos(a), sa = Math.sin(a);
      wx = x * ca - y * sa; wy = x * sa + y * ca;
    });
    ctx.restore();
    if (j.hand.shape !== "arm") {
      ctx.beginPath();
      ctx.moveTo(-9, -37); ctx.quadraticCurveTo(-1, 0, -9, 37); ctx.lineTo(21, 36); ctx.quadraticCurveTo(29, 0, 21, -36); ctx.closePath();
      ctx.fillStyle = "#f7f7f7"; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-9, 37 * s); ctx.lineTo(21, 36 * s); ctx.quadraticCurveTo(26, 26 * s, 26, 17 * s); ctx.lineTo(-5, 24 * s); ctx.closePath();
      ctx.fillStyle = "#cfcfd2"; ctx.fill();
    }
    ctx.restore();
  }

  function drawBody() {
    if (visibleTo > 1200) {
      const g = ctx.createLinearGradient(330, 0, 700, 0);
      g.addColorStop(0.49, BLUE); g.addColorStop(0.51, ORANGE);
      fill(A.legs, g); fill(A.legsIn, NAVY); fill(A.crotch, DARK);
      line(A.creases, FOLD, 2.5);
    }
    fill(A.neck, SKIN, body);
    // the chin throws a shadow on the neck, wherever the head goes
    ctx.save();
    ctx.beginPath(); add(A.neck, body); ctx.clip();
    headSpace(); ctx.translate(8 - v.yaw * 6, 27 + v.pitch * 4);
    fill(A.face, SHADE, jaw);
    ctx.restore();
    fill(A.shirt, "#f7f7f7", body);
    fill(A.shirtShade, "#bfbfc2", body);
    fill(A.blade, "#fd8301", tieWarp); fill(A.bladeD, "#d86101", tieWarp); fill(A.bladeK, "#e56b00", tieWarp);
    fill(A.collar, "#fbfbfb", body);
    fill(A.shirtShade.slice(14), "#bfbfc2", body);
    fill(A.knot, "#fd8301", body); fill(A.knotD, "#d86101", body);
    const g = ctx.createLinearGradient(262, 0, 762, 0);
    g.addColorStop(0.49, BLUE); g.addColorStop(0.51, ORANGE);
    fill(A.jacket, g, body);
    fill(A.jacket, NAVY, inner);
    fill(A.hem, DARK, body);
    fill(A.lapels, FOLD, body); fill(A.folds, FOLD, body);
    line(A.seams, FOLD, 2, body); line(A.flaps, FOLD, 4.5, body);
    fill(A.glintL, BLUE, body); fill(A.glintR, ORANGE, body);
    ctx.beginPath();
    for (const [x, y] of [[521, 943], [526, 1048]]) { body(x, y); disc(wx, wy, 11); }
    ctx.fillStyle = DARK; ctx.fill();
  }

  function headSpace() { // everything on the head turns about the base of the neck
    body(512, 452);
    ctx.translate(wx, wy + v.pitch * 5);
    ctx.rotate((v.roll + v.lean * 7 + alive * Math.sin(T * 0.83) * 0.7 + v.shake * Math.sin(T * 21) * 1.3) * RAD);
    ctx.translate(-512, -452);
  }
  const jaw = (x, y) => { // the chin follows the mouth; the face narrows a little on the far side of a turn
    const open = clamp((v.m4 - v.m3 - 2) / 44);
    wx = x + v.yaw * 5 + v.yaw * Math.abs(x - 512) * -0.02;
    wy = y + (y > 380 ? (y - 380) / 80 * open * 5 : 0);
  };
  const at = (depth, py = depth) => ctx.translate(v.yaw * 13 * depth, v.pitch * 9 * py);
  function part(depth, draw, py) { ctx.save(); at(depth, py); draw(); ctx.restore(); }

  function eye(cx, open, flipX) { // drawn for his right eye (viewer's left), mirrored for the other
    ctx.save();
    ctx.translate(cx, 297);
    if (flipX) ctx.scale(-1, 1);
    const happy = v.happy, o = clamp(open, 0, 1.2);
    const lid = lerp(lerp(8, -6.5, happy), -9, o);   // peak of the upper lid
    const low = lerp(lerp(9, -4, happy), 9.6, o);     // bottom of the lower lid
    const inX = 23.5, outX = -27, inY = lerp(5, 6, happy), outY = 3;
    const top = (dy) => { ctx.moveTo(outX, outY); ctx.bezierCurveTo(outX * 0.55, lid * 1.35 + dy, inX * 0.5, lid * 1.45 + dy, inX, inY); };
    if (o > 0.14) {
      ctx.save();
      ctx.beginPath(); top(0);
      ctx.bezierCurveTo(inX * 0.55, low * 1.25, outX * 0.5, low * 1.3, outX, outY);
      ctx.closePath(); ctx.fillStyle = "#fff"; ctx.fill(); ctx.clip();
      const gx = (flipX ? -1 : 1) * v.gx * 8.5 + 2, gy = v.gy * 4.6 + 0.4;
      ctx.beginPath(); disc(gx, gy, 10.7); ctx.fillStyle = "#482927"; ctx.fill();
      ctx.beginPath(); disc(gx, gy, 6.4); ctx.fillStyle = "#23110f"; ctx.fill();
      ctx.beginPath(); disc(gx + (flipX ? 5 : -5), gy - 4.4, 2.3); disc(gx + (flipX ? -3.5 : 3.5), gy + 3.6, 1.1); ctx.fillStyle = "#fff"; ctx.fill();
      ctx.restore();
    }
    ctx.lineCap = "round"; ctx.strokeStyle = INK; ctx.lineWidth = lerp(4.6, 3.6, clamp(o));
    ctx.beginPath(); top(0); ctx.stroke();
    ctx.lineWidth = 1.6; ctx.strokeStyle = "rgba(234,142,96,0.85)";
    ctx.beginPath(); ctx.moveTo(-19, lid * 0.75 - 2.5); ctx.quadraticCurveTo(-2, lid * 1.2 - 6.5, 17, lid * 0.7 - 1.5); ctx.stroke();
    ctx.restore();
  }

  function mouth() {
    const [w, c, ut, it, ib, ob, teeth, tongue, sk] = [v.m0, v.m1, v.m2, v.m3, v.m4, v.m5, v.m6, v.m7, v.m8];
    const cx = 514, lx = cx - w, rx = cx + w, ly = c + sk * 0.35, ry = c - sk;
    const curve = (y, k) => ctx.bezierCurveTo(cx - w * k, ly + (y - ly) * 4 / 3, cx + w * k, ry + (y - ry) * 4 / 3, rx, ry);
    const back = (y, k) => ctx.bezierCurveTo(cx + w * k, ry + (y - ry) * 4 / 3, cx - w * k, ly + (y - ly) * 4 / 3, lx, ly);
    const open = ib - it;
    ctx.beginPath(); ctx.moveTo(cx - w * 0.36, ob + 2); ctx.quadraticCurveTo(cx, ob + 5, cx + w * 0.36, ob + 2);
    ctx.quadraticCurveTo(cx, ob + 14, cx - w * 0.36, ob + 2); ctx.fillStyle = "#ee9a6b"; ctx.fill();
    // lips
    ctx.beginPath(); ctx.moveTo(lx + w * 0.06, ly + 1);
    ctx.bezierCurveTo(cx - w * 0.6, lerp(ly, ut, 0.8), cx - w * 0.36, ut - 1.2, cx - w * 0.2, ut - 1);
    ctx.quadraticCurveTo(cx, ut + 5, cx + w * 0.2, ut - 1);
    ctx.bezierCurveTo(cx + w * 0.36, ut - 1.2, cx + w * 0.6, lerp(ry, ut, 0.8), rx - w * 0.06, ry + 1);
    ctx.bezierCurveTo(cx + w * 0.56, ry + (ob - ry) * 1.32, cx - w * 0.56, ly + (ob - ly) * 1.32, lx + w * 0.06, ly + 1);
    ctx.fillStyle = "#fb7d6c"; ctx.fill();
    if (open > 2.2) {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(lx, ly); curve(it, 0.5); back(ib, 0.48); ctx.closePath();
      ctx.fillStyle = "#4c0f12"; ctx.fill(); ctx.clip();
      if (tongue > 0.03) {
        ctx.beginPath(); ctx.ellipse(cx - w * 0.16, ib + 2 - open * 0.12, w * 0.42, open * 0.5 * tongue, 0, 0, 7);
        ctx.ellipse(cx + w * 0.16, ib + 2 - open * 0.12, w * 0.42, open * 0.5 * tongue, 0, 0, 7);
        ctx.fillStyle = "#f76c65"; ctx.fill();
      }
      if (teeth > 0.03) {
        const h = open * teeth;
        ctx.beginPath(); ctx.moveTo(cx - w * 0.74, it - 8); ctx.lineTo(cx + w * 0.74, it - 8);
        ctx.quadraticCurveTo(cx + w * 0.7, it + h * 0.75, cx + w * 0.4, it + h + 1); ctx.quadraticCurveTo(cx, it + h + 5, cx - w * 0.4, it + h + 1);
        ctx.quadraticCurveTo(cx - w * 0.7, it + h * 0.75, cx - w * 0.74, it - 8); ctx.fillStyle = "#fff"; ctx.fill();
        if (teeth > 0.7) { ctx.strokeStyle = "rgba(150,120,125,0.35)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cx - w * 0.6, it + h * 0.42); ctx.quadraticCurveTo(cx, it + h * 0.66, cx + w * 0.6, it + h * 0.42); ctx.stroke(); }
      }
      ctx.restore();
    }
    ctx.lineCap = "round"; ctx.strokeStyle = open > 3 ? "rgba(90,20,22,0.75)" : "#7c2f2c"; ctx.lineWidth = open > 3 ? 1.6 : 2.6;
    ctx.beginPath(); ctx.moveTo(lx, ly); curve(it, 0.5); ctx.stroke();
    ctx.strokeStyle = "#2c1414"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 5, ly + 2.4); ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 2.4); ctx.stroke();
    ctx.strokeStyle = "rgba(255,205,190,0.75)"; ctx.lineWidth = 1.7;
    const gy = (ib + ob) / 2;
    ctx.beginPath(); ctx.moveTo(cx - 17, gy - 1); ctx.lineTo(cx - 8, gy + 1); ctx.moveTo(cx + 8, gy + 1); ctx.lineTo(cx + 17, gy - 1); ctx.stroke();
  }

  const hairWarp = (x, y) => { // roots stay, tips swing; the outer locks breathe on their own
    const t = clamp((y - 88) / 185), k = t * Math.sqrt(t), out = Math.abs(x - 512) / 180;
    const sway = alive * Math.sin(T * 1.9 + y * 0.021 + (x > 512 ? 1.4 : 0)) * 1.7;
    const gust = wind * Math.sin(T * 13 + x * 0.03 + y * 0.02) * 3.4;
    wx = x + v.yaw * (4 + 5 * t) + (v.hairX * 9 + sway + gust) * k + (x - 512) * Math.abs(wind) * 0.035 * k;
    wy = y + v.pitch * 6 * t + v.hairY * 7 * k * (0.5 + out) - Math.abs(wind) * 9 * k * out;
  };
  let capImg = null;
  function drawHead() {
    const since = now - blinkAt, bl = since < 130 * blinks + 40 ? Math.sin(clamp((since % 150) / 140) * Math.PI) : 0;
    ctx.save();
    headSpace();
    part(-0.35, () => { fill(A.ear, SKIN); fill(A.earIn, "#e9865b"); fill(A.earR, SKIN); fill(A.earInR, "#e9865b"); }, -0.1);
    fill(A.face, SKIN, jaw);
    ctx.save(); // the fringe shades the forehead
    ctx.beginPath(); add(A.face, jaw); ctx.clip(); ctx.translate(2.5, 5);
    traced([[SHADE, RIG.hair[0][1]]], hairWarp);
    ctx.restore();
    part(0.72, () => {
      const lift = v.brow * 1.1;
      ctx.save(); ctx.translate(450, 266 - lift); ctx.rotate(-v.brow * 0.006); ctx.translate(-450, -266); fill(A.brow, "#191826"); ctx.restore();
      ctx.save(); ctx.translate(576, 266 - lift - v.browR * 1.1); ctx.rotate(v.brow * 0.006); ctx.translate(-576, -266); fill(A.browR, "#191826"); ctx.restore();
    }, 0.6);
    part(0.78, () => {
      eye(461, v.eye * (1 - v.happy * 0.96) * (1 - bl), false);
      eye(565, v.eye * (1 - v.happy * 0.96) * (1 - bl) * (1 - v.wink), true);
    });
    part(1, () => {
      ctx.lineCap = "round";
      line(A.noseWing, "#ee9468", 2.2); fill(A.noseShade, SHADE); line(A.nostril, "#33201f", 2.3);
    });
    part(0.8, mouth);
    traced(RIG.hair, hairWarp);
    part(0.86, () => {
      ctx.save(); ctx.translate(2, 3.4); line(A.lens, "rgba(226,122,80,0.55)", 2.6); line(A.lensR, "rgba(226,122,80,0.55)", 2.6); ctx.restore();
      // a glint slides across the lenses as he turns
      ctx.save(); ctx.beginPath(); add(A.lens); add(A.lensR); ctx.clip();
      ctx.globalAlpha = 0.07 + 0.16 * Math.min(1, Math.abs(vel.yaw) * 0.6); ctx.fillStyle = "#fff"; ctx.beginPath();
      for (const cx of [458, 568]) { const g = cx + v.yaw * 34 - 14; ctx.moveTo(g, 268); ctx.lineTo(g + 15, 268); ctx.lineTo(g - 13, 348); ctx.lineTo(g - 28, 348); ctx.closePath(); }
      ctx.fill(); ctx.restore();
      line(A.lens, INK, 3.1); line(A.lensR, INK, 3.1); line(A.bridge, INK, 3.6);
      fill(A.temple, INK); fill(A.templeR, INK); fill(A.pad, INK); fill(A.padR, INK);
    });
    if (v.cap > 0.01 && capImg && capImg.complete && capImg.naturalWidth) { // graduation cap drops onto his hair
      const w = 336, h = w * capImg.naturalHeight / capImg.naturalWidth, d = 1 - v.cap;
      ctx.globalAlpha = clamp(v.cap * 1.6);
      ctx.translate(520 + v.yaw * 6, 106 - d * 210 + v.hairY * 5); ctx.rotate((-5 + d * 26 + v.hairX * 1.5) * RAD);
      ctx.drawImage(capImg, -w / 2, -h * 0.62, w, h);
    }
    if (v.spark > 0.02) { // idea!
      ctx.lineCap = "round"; ctx.lineWidth = 9; ctx.strokeStyle = "#daff3e"; ctx.globalAlpha = clamp(v.spark);
      ctx.beginPath();
      for (let i = -2; i <= 2; i++) {
        const a = -Math.PI / 2 + i * 0.42, r0 = 205 + 30 * v.spark, r1 = r0 + 34 * v.spark;
        ctx.moveTo(512 + Math.cos(a) * r0, 236 + Math.sin(a) * r0); ctx.lineTo(512 + Math.cos(a) * r1, 236 + Math.sin(a) * r1);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, -BOX.x * k, -BOX.y * k);
    ctx.lineJoin = "round"; ctx.lineCap = "butt";
    // jump: squash and stretch about the feet
    ctx.translate(512, 1536); ctx.scale(1 + v.squash * 0.6 - v.hop * 0.00012, 1 - v.squash + v.hop * 0.0002); ctx.translate(-512, -1536 - v.hop);
    br = alive * Math.sin(T * 1.75);
    const l = solve("L"), r = solve("R");
    drawBody();
    drawHead();
    // arms last; when crossed, his left hand rests on top of the other sleeve
    const top = r.hand.shape === "arm";
    drawSleeve(r);
    if (!top) drawHand(r);
    // hand first would hide under the cuff's own sleeve, so: sleeve, then hand and cuff
    drawSleeve(l); drawHand(l);
    if (top) drawHand(r);
    if (visibleTo > 1290) { // no hard edge at the knees
      ctx.setTransform(k, 0, 0, k, -BOX.x * k, -BOX.y * k);
      const g = ctx.createLinearGradient(0, 1290, 0, 1500);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "#000");
      ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = g; ctx.fillRect(BOX.x, 1290, BOX.w, 320); ctx.globalCompositeOperation = "source-over";
    }
  }

  /* ---------- frame loop ---------- */
  let raf = 0, lastTs = 0, lastDraw = 0, awakeUntil = 0, cost = 0;
  function wake(ms = 900) {
    awakeUntil = Math.max(awakeUntil, performance.now() + ms);
    if (!raf && started) { lastTs = 0; raf = requestAnimationFrame(frame); }
  }
  function frame(ts) {
    raf = 0;
    now = performance.now();
    const busy = now < awakeUntil || over;
    // idle, or only dimly visible behind phone content: draw every other frame
    if ((!busy || !onScreen()) && ts - lastDraw < 30) { raf = requestAnimationFrame(frame); return; }
    const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.001, 0.05) : 0.016;
    lastTs = lastDraw = ts;
    T += dt;
    const attentive = now - touchedAt < (onScreen() ? 22000 : 1500);
    alive += ((attentive && !calm() ? 1 : 0) - alive) * (1 - Math.exp(-dt * 1.6));
    if (alive < 0.004 && !attentive) alive = 0;
    wind += (0 - wind) * (1 - Math.exp(-dt * 3.2));
    if (Math.abs(wind) < 0.003) wind = 0;
    look();
    // hair and tie are dragged by the head and body
    const quiet = calm() ? 0 : 1;
    to.hairX = clamp(-vel.roll * 0.03 - vel.yaw * 0.28 - vel.lean * 0.3 - wind * 0.9, -2.2, 2.2) * quiet;
    to.hairY = clamp(-vel.hop * 0.0028 - vel.pitch * 0.12, -1.8, 1.8) * quiet;
    to.tie = clamp(-vel.lean * 3 - vel.yaw * 0.5, -7, 7) * quiet;
    // swap the drawn hand halfway through a move, when it is quickest
    if (nextL && Math.abs(to.lf - v.lf) < Math.max(26, Math.abs(vel.lf) * 0.2)) { handL = nextL; nextL = null; v.popL = 0.8; vel.popL = 2; }
    if (nextR && Math.abs(to.rf - v.rf) < Math.max(26, Math.abs(vel.rf) * 0.2)) { handR = nextR; nextR = null; v.popR = 0.8; vel.popR = 2; }
    const energy = stepSprings(dt);
    draw();
    cost = cost * 0.9 + (performance.now() - now) * 0.1;
    if (energy > 0.05 || v.wave > 0.02) awakeUntil = Math.max(awakeUntil, now + 120);
    if (busy || energy > 0.004 || alive > 0 || wind || now - blinkAt < 500) raf = requestAnimationFrame(frame);
  }

  /* ---------- camera: the canvas itself moves on the compositor, no redraw ---------- */
  const BOX = { x: -30, y: -110, w: 1084, h: 1646 };
  let W = 1, H = 1, cover = 1, zBase = 1, k = 1, visibleTo = 1536, progress = 0, camX = 0, camY = 0;
  const stage = $("stage");
  const zoomAt = (p) => Math.min(0.84 + 0.055 * smooth(p), W / H * 900 / 895);
  function place() {
    const aspect = W / H, z = zoomAt(progress), s = cover * z;
    const fy = 541 + 13 * smooth(progress) + 118 * (1 - smooth((aspect - 0.55) / 0.45));
    const x = W / 2 + s * (430 + 0.74 * BOX.x - 800) + camX, y = H / 2 + s * (158 + 0.74 * BOX.y - fy) + camY;
    canvas.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${(z / zBase).toFixed(4)})`;
    head.x = x + s * 0.74 * (512 - BOX.x); head.y = y + s * 0.74 * (300 - BOX.y); head.r = s * 0.74 * 200;
    return y;
  }
  const head = { x: 0, y: 0, r: 1 };
  function resize() {
    const w = innerWidth, h = stage ? stage.offsetHeight : innerHeight;
    if (w === W && h === H) return;
    W = w; H = h;
    cover = Math.max(W / 1600, H / 900);
    zBase = zoomAt(1);
    const y = place(), scale = cover * zBase * 0.74, dpr = Math.min(devicePixelRatio || 1, 2);
    // only as tall as the part that can be on screen
    const cssH = Math.min(BOX.h * scale, H - y + 70), cssW = BOX.w * scale;
    k = scale * dpr;
    visibleTo = cssH / scale + BOX.y;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`; canvas.style.height = `${cssH}px`;
    draw();
  }

  /* ---------- page events ---------- */
  let tops = [], want = "hero", sectionTimer = 0;
  function setSection(id) {
    if (!SCENES[id] || id === section) return;
    section = id; base = SCENES[id];
    clearTimeout(actTimer); over = null; // acts give way at once; the springs carry on from here
    if (id === "education" && !capImg) { capImg = new Image(); capImg.onload = () => wake(); capImg.src = "assets/props/gradcap.webp"; }
    touchedAt = Math.max(touchedAt, performance.now() - 14000);
    aim(); planIdle(); wake(1200);
    listeners.forEach((fn) => fn(id));
  }
  function pickSection(from = scrollY) {
    const y = from + H * 0.45;
    let id = "hero";
    for (const [sid, top] of tops) if (top <= y) id = sid;
    if (id === want) return;
    want = id;
    clearTimeout(sectionTimer); // wait for the scroll to settle, so a fling doesn't flick through poses
    sectionTimer = setTimeout(() => setSection(want), 180);
  }
  function measure() {
    tops = [...document.querySelectorAll("main section[id]")].map((n) => [n.id, n.getBoundingClientRect().top + scrollY]);
    resize(); place(); pickSection();
  }
  // p: page progress; speed: scroll speed in px/s; x, y: parallax offset in px
  let whoaAt = 0;
  function scroll(p, speed, x, y, top) {
    progress = p; camX = x; camY = y;
    place(); pickSection(top);
    if (Math.abs(speed) > 60 && !calm()) {
      const g = clamp(speed / 3800, -1, 1);
      if (Math.abs(g) > Math.abs(wind)) wind = g;
      touchedAt = performance.now();
      wake(300);
      if (Math.abs(speed) > 5200 && touchedAt - whoaAt > 6000 && onScreen()) { whoaAt = touchedAt; act("whoa"); }
    }
  }
  function pointer(x, y) {
    const t = performance.now(), dx = x - head.x, dy = y - head.y, d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / (head.r * 1.6));
    pointerX = dx / d * m; pointerY = dy / d * m;
    pointerAt = touchedAt = t;
    wake(300);
  }
  function start() {
    if (started) return;
    started = true;
    touchedAt = performance.now();
    measure();
    clearTimeout(sectionTimer);
    section = want; base = SCENES[section] || SCENES.hero;
    aim();
    for (const key of KEYS) v[key] = to[key]; // begin settled
    handL = L[base.l]; handR = R[base.r]; nextL = nextR = null;
    draw();
    canvas.classList.add("is-on");
    addEventListener("load", measure);
    addEventListener("resize", measure, { passive: true });
    if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.body);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
    $("hero")?.addEventListener("click", (event) => { // poke him
      if (event.target.closest("a, button, input, textarea, label, [data-detail], [role='button'], .panel")) return;
      act(["hello", "cheer", "laugh", "groove"][clicks++ % 4], true);
      touchedAt = performance.now();
    });
    planIdle(); planBlink(); wake();
    if (section === "hero") setTimeout(() => section === "hero" && act("hello"), 700);
    listeners.forEach((fn) => fn(section));
  }

  window.Toon = {
    start, scroll, pointer, measure, play: (name) => act(name, true), onScene: (fn) => listeners.add(fn),
    _go: (id) => { clearTimeout(sectionTimer); want = id; setSection(id); },
    _freeze: (id, name) => { // for still checks: settle in a pose without animation
      clearTimeout(actTimer); clearTimeout(idleTimer); clearTimeout(blinkTimer); base = SCENES[id]; section = id; over = name || null; aim();
      for (const key of KEYS) { v[key] = to[key]; vel[key] = 0; }
      const s = { ...base, ...(over || {}) }; handL = L[s.l]; handR = R[s.r]; nextL = nextR = null; v.popL = v.popR = 1;
      cancelAnimationFrame(raf); raf = 0; draw();
    },
    _state: () => ({ section, over, busy: !!raf, alive: +alive.toFixed(2), cost: +cost.toFixed(2), px: [canvas.width, canvas.height], v }),
  };
})();
