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
  const rims = {}; // blue light from the left, orange from the right
  let knees = null;
  function rim(x0, x1) {
    if (rims[x0]) return rims[x0];
    const g = rims[x0] = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0.49, BLUE); g.addColorStop(0.51, ORANGE);
    return g;
  }
  // shapes drawn as they are get built once and reused
  function fixed(path) {
    if (path.ready) return path.ready;
    const p = path.ready = new Path2D();
    for (const q of path) q[0] === 0 ? p.moveTo(q[1], q[2]) : q[0] === 1 ? p.lineTo(q[1], q[2]) : q[0] === 2 ? p.bezierCurveTo(q[1], q[2], q[3], q[4], q[5], q[6]) : p.closePath();
    return p;
  }
  function fill(path, color, warp) {
    ctx.fillStyle = color;
    if (!warp) { ctx.fill(fixed(path)); return; }
    ctx.beginPath(); add(path, warp); ctx.fill();
  }
  function line(path, color, width, warp) {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    if (!warp) { ctx.stroke(fixed(path)); return; }
    ctx.beginPath(); add(path, warp); ctx.stroke();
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

  function still(layer) { // a traced layer as it is
    if (layer.ready) return layer.ready;
    const p = layer.ready = new Path2D();
    for (const q of layer[1]) { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 6) p.bezierCurveTo(q[i], q[i + 1], q[i + 2], q[i + 3], q[i + 4], q[i + 5]); p.closePath(); }
    return p;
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
    dust: [338, 852, 578, 716, "flat", -32],
    palms: [318, 905, 446, 800, "flat", -62],
    back: [78, 706, 174, 478, "thumb", -24, true],
  };
  const flip = (p, shape = p[4]) => [1024 - p[0], p[1], 1024 - p[2], p[3], shape, 180 - p[5], !p[6]];
  const R = {
    rest: flip(L.rest), wave: flip(L.wave), thumb: flip(L.thumb), cheer: flip(L.cheer), heart: flip(L.heart),
    dust: flip(L.dust), palms: flip(L.palms),
    palm: [690, 915, 833, 868, "palm", -20],
    point: [707, 880, 819, 726, "point", -47],
    cross: [722, 900, 424, 852, "arm", -148],
    under: [714, 928, 470, 945, "tuck", 190, true],
    back: [946, 706, 850, 478, "thumb", -156], // seen from behind: arms up, thumbs pointing at his name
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
  for (const k in L) L[k] = bones(SL, L[k], k !== "palm" && k !== "back");
  for (const k in R) R[k] = bones(SR, R[k], k === "palm" || k === "point" || k === "back");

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
    player: { view: "back", l: "back", r: "back", zoom: 1 },
    playerSuit: { l: "thumb", r: "rest", mouth: "grin", roll: 3, brow: 3 }, // the suit has no name on its back, so he stays facing front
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
    // changing clothes: look down, vanish in the cloud, jump out, brush each shoulder, clap the dust off, thumbs up
    change: [[230, { pitch: 0.9, gy: 0.9, gx: 0, brow: 6, mouth: "oh", squash: 0.035 }],
      [880, { l: "cross", r: "cross", shake: 1.6, happy: 1, mouth: "smirk", dip: 0.7, lean: 0.12 }],
      [640, { l: "cheer", r: "cheer", mouth: "laugh", happy: 1, brow: 7, hopv: 780, wave: 0.5 }],
      [460, { pitch: 1.1, gy: 1, gx: -0.2, brow: 8, mouth: "oh", eye: 1.1 }],
      [980, { l: "dust", brushL: 1, yaw: 0.8, gx: 0.9, gy: 0.9, pitch: 0.4, roll: 5, mouth: "smirk", brow: 3 }],
      [980, { r: "dust", brushR: 1, yaw: -0.8, gx: -0.9, gy: 0.9, pitch: 0.4, roll: -5, mouth: "smirk", brow: 3 }],
      [620, { l: "palms", r: "palms", brushL: 0.8, brushR: 0.8, pitch: 0.5, gy: 0.8, gx: 0, mouth: "grin" }],
      [950, { l: "thumb", wink: 1, mouth: "grin", roll: 5, brow: 4, hopv: 240 }], [150, { mouth: "grin" }]],
    // from behind: both thumbs jab at the name, then one after the other, a sway, a look to each side
    thumbs: [[170, { lf: 13, rf: -13, hopv: 170 }], [190, { lf: -5, rf: 5 }], [170, { lf: 13, rf: -13, hopv: 170 }], [190, { lf: -5, rf: 5 }], [420, { lf: 7, rf: -7, roll: 3 }], [120, {}]],
    turns: [[230, { lf: 14, roll: -4 }], [230, { rf: -14, roll: 4 }], [230, { lf: 14, roll: -4 }], [230, { rf: -14, roll: 4 }], [120, {}]],
    sway: [[420, { lean: 0.32, roll: 5, lf: 5, rf: -5 }], [420, { lean: -0.32, roll: -5, lf: 5, rf: -5 }], [420, { lean: 0.32, roll: 5 }], [150, {}]],
    sides: [[620, { yaw: 1, roll: 3 }], [620, { yaw: -1, roll: -3 }], [150, {}]],
    dazzle: [[520, { happy: 0.9, eye: 0.5, pitch: 0.4, roll: -4, mouth: "smirk" }], [250, { brow: 5, mouth: "grin" }]],
  };
  const IDLE = {
    player: ["thumbs", "sway", "turns", "sides", "thumbs"], hero: ["look", "glasses", "groove", "shrug", "wink", "hello"], experience: ["nod", "look", "wink", "laugh"],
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
    m6: [0, 16, 1], m7: [0, 16, 1], m8: [0, 14, 0.8], wave: [0, 7, 1], brushL: [0, 13, 1], brushR: [0, 13, 1], shake: [0, 9, 1], cap: [0, 9, 0.55], zoom: [1, 5, 1], spark: [0, 9, 0.8],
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
    to.wave = s.wave || 0; to.brushL = s.brushL || 0; to.brushR = s.brushR || 0; to.shake = s.shake || 0; to.cap = s.cap || 0; to.zoom = s.zoom ? (small() ? 1.15 : 1.07) : 1; to.spark = s.spark || 0; to.squash = s.squash || 0;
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
      if (!document.hidden && !over && onScreen()) act(pick(base === SCENES.playerSuit ? IDLE.hero : IDLE[section]));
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
  const small = () => W < 900; // the measured width: asking the window for it here would lay out the page in every frame
  const onScreen = () => !small() || section === "hero" || section === "player" || section === "contact";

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
    const rub = v[left ? "brushL" : "brushR"] * Math.sin(T * 15 + (left ? 0 : Math.PI)) * (left ? 1 : -1);
    const u = (v[k + "u"] + v.lean * 5 + br * 0.5 + rub * 5) * RAD, ul = v[k + "ul"] * (1 - 0.06 * turn);
    const f = u + (v[k + "f"] + wob * (left ? 13 : -13) + rub * 10) * RAD, fl = v[k + "fl"] * (1 - 0.1 * turn);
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
    if (j.hand.shape !== "arm") {
      ctx.fillStyle = SKIN;
      if (worn === "kit") { ctx.beginPath(); disc(-2, 0, 28.5); ctx.fill(); } else ctx.fillRect(-22, -30, 30, 60); // a bare wrist can bend
    }
    const bend = j.lag * RAD * (j.hand.mir ? -1 : 1);
    if (Math.abs(bend) < 1e-4) {
      for (const layer of RIG.hands[j.hand.shape]) { ctx.fillStyle = layer[0]; ctx.fill(still(layer), "evenodd"); }
    } else traced(RIG.hands[j.hand.shape], (x, y) => { // fingers trail behind the wrist
      if (x <= 30) { wx = x; wy = y; return; }
      const d = (x - 30) / 170, a = bend * d;
      const ca = Math.cos(a), sa = Math.sin(a);
      wx = x * ca - y * sa; wy = x * sa + y * ca;
    });
    ctx.restore();
    if (worn === "kit" && j.hand.shape !== "arm") { // bare wrist: skin runs on into the hand
      ctx.fillStyle = SKIN; ctx.beginPath(); disc(23, 0, 25); ctx.fill(); ctx.fillRect(-12, -23, 34, 46);
    } else if (j.hand.shape !== "arm") {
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
      const g = rim(330, 700);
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
    const g = rim(262, 762);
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


  /* ---------- the jersey: Paragon.U Table Tennis Club, made by 2R Sport ----------
     The print (dots, slash, logos) is painted once into small textures, then laid on the
     body in thin rows that follow the same bend as the rest of him. */
  let wear = "suit";                  // what the visitor chose
  let worn = "suit", view = "front";  // what is drawn right now
  const J = {
    shape: parse("M441 490 C 432 506 420 518 407 525 L299 575 C 288 588 284 610 285 640 L312 756 C 326 806 334 856 336 906 C 338 990 328 1090 320 1184 C 380 1210 450 1220 512 1220 C 574 1220 644 1210 704 1184 C 696 1090 686 990 688 906 C 690 856 698 806 712 756 L739 640 C 740 610 736 588 725 575 L617 525 C 604 518 592 506 583 490 L512 596Z"),
    neck: parse("M449 396 L449 486 C 458 520 486 558 512 584 C 538 558 566 520 576 486 L576 396Z"),
    bones: parse("M470 518 C 482 526 492 536 500 546 M554 518 C 542 526 532 536 524 546"),
    collar: parse("M449 478 C 440 486 435 496 434 506 C 448 548 484 588 512 614 C 540 588 576 548 590 506 C 589 496 584 486 576 478 C 574 514 542 556 512 584 C 482 556 451 514 449 478Z"),
    collarEdge: parse("M434 506 C 448 548 484 588 512 614 C 540 588 576 548 590 506"),
    shoulderL: parse("M286 581 L408 524 L436 604 L404 706 L332 742 L314 712 L300 650 L286 612Z"),
    seamL: parse("M282 598 C 294 640 304 690 314 744"),
    folds: parse("M330 770 C 356 812 392 838 430 850 C 396 856 356 838 334 806Z M694 770 C 668 812 632 838 594 850 C 628 856 668 838 690 806Z M338 960 C 372 1000 404 1016 446 1022 C 408 1034 364 1018 338 990Z M686 1030 C 652 1068 618 1086 574 1092 C 612 1104 658 1090 686 1060Z M470 1218 C 480 1170 484 1130 482 1090 C 494 1130 496 1176 490 1219Z"),
    hem: parse("M322 1170 C 382 1196 450 1206 512 1206 C 574 1206 642 1196 702 1170"),
    shorts: parse("M324 1150 L700 1150 C 712 1250 722 1350 726 1448 C 672 1466 602 1468 548 1456 C 542 1410 530 1366 512 1330 C 494 1366 482 1410 476 1456 C 422 1468 352 1466 298 1448 C 302 1350 312 1250 324 1150Z"),
    shortsHem: parse("M302 1430 C 352 1448 422 1450 474 1438 M722 1430 C 672 1448 602 1450 550 1438"),
    legs: parse("M330 1400 L346 1560 L452 1560 L466 1400Z M694 1400 L678 1560 L572 1560 L558 1400Z"),
    bolt: parse("M17.5 0 L70 0 C 94 0 105 17 105 34 C 105 55 92 65 80 77 L101 98 L74 98 L61 85 L47 85 L81 51 C 90 42 89 17.5 70 17.5 L30 17.5 L24 39 L60 39 L0 97.5 L16 52 L1 52Z"),
    flame: parse("M340 28 C 320 24 306 20 292 18 C 300 28 302 34 290 40 C 300 44 300 50 296 60 C 304 60 308 66 306 76 C 316 78 330 88 345 86 C 370 82 378 62 374 44 C 368 26 352 24 340 28Z"),
    grip: parse("M226 230 L322 181 C 318 200 312 212 306 224 L280 240 C 262 240 244 238 226 230Z"),
    handle: parse("M279 238 L306 225 L342 302 L318 314Z"),
    crack: parse("M300 72 C 280 84 268 100 260 122 M232 118 C 242 126 246 132 244 142 M232 150 C 242 148 250 150 252 162 M262 128 C 268 138 276 140 284 136 M270 150 C 266 156 268 162 274 166"),
  };
  Object.assign(J, { // seen from behind
    backShape: parse("M441 490 C 432 506 420 518 407 525 L299 575 C 288 588 284 610 285 640 L312 756 C 326 806 334 856 336 906 C 338 990 328 1090 320 1184 C 380 1210 450 1220 512 1220 C 574 1220 644 1210 704 1184 C 696 1090 686 990 688 906 C 690 856 698 806 712 756 L739 640 C 740 610 736 588 725 575 L617 525 C 604 518 592 506 583 490 C 560 512 464 512 441 490Z"),
    backNeck: parse("M438 360 C 441 412 446 442 445 464 C 443 484 437 496 426 508 C 466 525 558 525 598 508 C 587 496 581 484 579 464 C 578 442 583 412 586 360Z"),
    backCollar: parse("M433 494 C 466 511 558 511 591 494 L598 507 C 558 528 466 528 426 507Z"),
    backCollarEdge: parse("M426 507 C 466 528 558 528 598 507"),
    neckShade: parse("M588 360 C 583 412 578 442 579 464 C 581 484 587 496 598 508 L 584 513 C 572 498 566 480 565 456 C 564 424 570 392 574 360Z"),
    neckSoft: parse("M488 430 C 487 458 484 480 473 504 C 491 486 498 460 488 430Z M536 430 C 537 458 540 480 551 504 C 533 486 526 460 536 430Z"),
    neckLight: parse("M446 424 C 449 446 449 464 446 480"),
    skull: parse("M392 322 C 398 356 410 380 428 398 C 440 410 445 422 447 440 L577 440 C 579 422 584 410 596 398 C 614 380 626 356 632 322Z"),
    ear: parse("M408 300 C 392 280 368 284 364 308 C 362 332 374 354 388 368 C 396 375 406 374 411 366Z"),
    earBack: parse("M398 304 C 388 316 388 342 402 360 C 392 334 394 318 404 308Z"),
    hairBack: parse("M344 214 C 352 130 420 80 512 79 C 604 80 672 130 680 214 C 685 250 676 282 654 304 C 640 318 630 332 623 350 C 614 370 602 388 590 402 C 588 410 586 416 582 424 C 577 416 573 411 568 407 C 564 418 560 426 553 435 C 549 424 545 417 540 411 C 534 424 528 433 519 442 C 514 430 511 421 508 412 C 501 424 494 431 485 438 C 483 427 481 418 478 410 C 471 419 465 425 456 430 C 455 421 454 414 452 407 C 446 412 442 415 436 418 C 434 402 424 384 412 366 C 402 340 390 320 372 306 C 348 284 339 250 344 214Z"),
    backFolds: parse("M322 742 C 356 770 392 782 430 776 C 396 796 350 790 324 764Z M702 742 C 668 770 632 782 594 776 C 628 796 674 790 700 764Z M340 930 C 392 968 452 978 520 966 C 460 996 380 990 340 958Z M684 1000 C 640 1040 590 1052 530 1044 C 590 1070 652 1060 686 1026Z"),
  });
  J.earR = mirror(J.ear); J.earBackR = mirror(J.earBack);
  // locks run from the crown down to the nape: start, bend, tip, width
  const locks = (list) => list.map(([x, y, a, b, X, Y, w]) => {
    const l = Math.hypot(X - x, Y - y), nx = (y - Y) / l * w, ny = (X - x) / l * w;
    return parse(`M${x} ${y} Q${(a + nx).toFixed(1)} ${(b + ny).toFixed(1)} ${X} ${Y} Q${(a - nx).toFixed(1)} ${(b - ny).toFixed(1)} ${x} ${y}Z`);
  }).flat();
  J.locks = locks([[530, 140, 440, 112, 364, 232, 15], [500, 150, 418, 172, 384, 292, 17], [512, 164, 430, 222, 430, 354, 16], [488, 206, 452, 290, 470, 398, 17], [524, 176, 480, 280, 506, 412, 15],
    [540, 138, 634, 118, 664, 234, 15], [566, 152, 624, 178, 642, 288, 16], [548, 160, 606, 226, 596, 350, 16], [566, 218, 588, 300, 558, 402, 16], [536, 178, 556, 270, 532, 408, 12],
    [446, 186, 392, 230, 376, 286, 9], [420, 262, 402, 310, 420, 366, 9], [612, 206, 654, 240, 646, 292, 9], [620, 280, 620, 322, 600, 372, 8], [522, 132, 500, 98, 440, 100, 10], [540, 130, 574, 98, 622, 114, 9]]);
  J.shine = locks([[470, 176, 414, 220, 404, 300, 5], [500, 200, 462, 268, 452, 350, 5], [584, 184, 622, 226, 622, 296, 5], [552, 212, 576, 280, 576, 352, 5], [530, 214, 520, 290, 520, 370, 4]]);
  J.shoulderR = mirror(J.shoulderL); J.seamR = mirror(J.seamL);
  const BODY = { x: 272, y: 470, w: 480, h: 764 }, ARM = { w: 204, h: 128 };
  const tint = (t) => { // print colours: blue, violet, magenta
    const a = t < 0.5 ? [74, 118, 214] : [128, 72, 222], b = t < 0.5 ? [128, 72, 222] : [214, 70, 210], q = (t % 0.5) * 2;
    return `rgb(${a.map((n, i) => Math.round(lerp(n, b[i], t >= 1 ? 1 : q))).join()})`;
  };
  let tex = null, texK = 0;
  function sheet(w, h, res, paint) {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = Math.ceil(w * res); c.height = Math.ceil(h * res); g.scale(res, res); paint(g);
    return c;
  }
  function put(g, path, color, width) { // these paths are drawn as they are, on another canvas
    g.beginPath();
    for (const q of path) q[0] === 0 ? g.moveTo(q[1], q[2]) : q[0] === 1 ? g.lineTo(q[1], q[2]) : q[0] === 2 ? g.bezierCurveTo(q[1], q[2], q[3], q[4], q[5], q[6]) : g.closePath();
    if (width) { g.strokeStyle = color; g.lineWidth = width; g.lineCap = "round"; g.stroke(); } else { g.fillStyle = color; g.fill(); }
  }
  function dots(g, x0, x1, y0, y1, dir, amount) { // amount(x, y): 0..1, where and how strong the print is
    let r = 0;
    for (let y = y0; y < y1; y += 6.6, r++) for (let x = x0 + (r % 2 ? 8.6 : 3.2); x < x1 - 1; x += 10.8) {
      const a = amount(x, y);
      if (a < 0.04) continue;
      const t = dir > 0 ? (x - x0) / (x1 - x0) : 1 - (x - x0) / (x1 - x0);
      g.globalAlpha = Math.min(1, a); g.fillStyle = tint(t);
      g.beginPath(); g.ellipse(x, y, 1.7 + 1.5 * t, 2.1 + 1.8 * t, 0, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }
  function glow(g, x0, x1, y0, y1, amount) {
    const l = g.createLinearGradient(x0, 0, x1, 0);
    l.addColorStop(0, "rgba(44,52,140,0.15)"); l.addColorStop(0.45, "rgba(74,34,140,0.5)"); l.addColorStop(1, "rgba(128,24,150,0.85)");
    g.fillStyle = l;
    for (let y = y0; y < y1; y += 4) { g.globalAlpha = clamp(amount(y)); g.fillRect(x0, y, x1 - x0, 4.2); }
    g.globalAlpha = 1;
  }
  function boltLogo(g, x, y, w, color) { g.save(); g.translate(x - w / 2, y - w * 0.47); g.scale(w / 105, w / 105); put(g, J.bolt, color); g.restore(); }
  function clubLogo(g, x, y, w, words = true) {
    g.save(); g.translate(x, y); g.scale(w / 485, w / 485); g.translate(-267, -250);
    put(g, J.flame, "#f4702c");
    g.beginPath(); g.arc(245, 147, 83, 0, 7); g.fillStyle = "#d83330"; g.fill();
    put(g, J.grip, "#f5ecdf"); put(g, J.handle, "#08090f"); put(g, J.crack, "#fff", 5);
    g.beginPath(); g.arc(355, 50, 20, 0, 7); g.fillStyle = "#fff"; g.fill();
    if (words) {
      g.textAlign = "center"; g.fillStyle = "#fff"; g.font = "700 82px Montserrat, sans-serif"; g.fillText("PARAGON.U", 267, 393, 485);
      g.fillRect(165, 422, 205, 9); g.fillStyle = "#f0403a"; g.font = "700 45px Montserrat, sans-serif"; g.fillText("TABLE TENNIS CLUB", 267, 487, 400);
    }
    g.restore();
  }
  const NAME = "UYLONG";
  function number24(g, x, y, h, inlay = "#161c46") { // tall numerals with a thin line running inside
    g.save(); g.translate(x, y); g.scale(h / 114, h / 114); g.lineJoin = "round"; g.lineCap = "butt";
    const p = new Path2D("M-49 -21 L-49 -30 C-49 -56 -10 -56 -10 -28 C-10 -4 -49 28 -49 49.5 L-3 49.5 M37 57 L37 -49.5 L33 -49.5 L6 22 L6 26 L57 26");
    g.strokeStyle = "#f3f5fb"; g.lineWidth = 15; g.stroke(p);
    g.strokeStyle = inlay; g.lineWidth = 2.3; g.stroke(new Path2D("M-49 -24 L-49 -30 C-49 -56 -10 -56 -10 -28 C-10 -4 -49 28 -49 49.5 L-7 49.5 M37 52 L37 -49.5 L33 -49.5 L6 22 L6 26 L53 26")); g.restore();
  }
  function jerseyName(g, x, y, text, w) { // condensed, slanted capitals
    g.save(); g.translate(x, y); g.transform(0.84, 0, -0.17, 1.12, 0, 0); g.textAlign = "center"; g.fillStyle = "#f3f5fb";
    g.font = "700 64px Montserrat, sans-serif"; g.fillText(text, 0, 0, w / 0.84); g.restore();
  }
  function flag(g, x, y, w) { // Cambodia: blue, red, blue, with Angkor Wat
    const h = w * 0.64; g.save(); g.translate(x - w / 2, y - h / 2);
    g.fillStyle = "#1c3fae"; g.fillRect(0, 0, w, h); g.fillStyle = "#e1202c"; g.fillRect(0, h / 4, w, h / 2); g.fillStyle = "#fff"; g.beginPath();
    const c = w / 2, b = h * 0.66; g.moveTo(c - w * 0.2, b); g.lineTo(c - w * 0.2, b - h * 0.08);
    for (const [dx, t] of [[-0.13, 0.2], [0, 0.32], [0.13, 0.2]]) { g.lineTo(c + (dx - 0.045) * w, b - h * 0.1); g.lineTo(c + dx * w, b - h * t); g.lineTo(c + (dx + 0.045) * w, b - h * 0.1); }
    g.lineTo(c + w * 0.2, b - h * 0.08); g.lineTo(c + w * 0.2, b); g.closePath(); g.fill();
    g.strokeStyle = "rgba(255,255,255,0.65)"; g.lineWidth = 1; g.strokeRect(0, 0, w, h); g.restore();
  }
  // the slash runs from his left armpit down to the middle
  const SLASH = { x1: 722, y1: 780, x2: 505, y2: 992 }, slashY = (x) => SLASH.y1 + (x - SLASH.x1) * (SLASH.y2 - SLASH.y1) / (SLASH.x2 - SLASH.x1);
  function makeKit() {
    if (tex && texK >= k * 0.99) return tex;
    texK = k;
    const panel = (back) => sheet(BODY.w, BODY.h, k, (g) => {
      g.translate(-BODY.x, -BODY.y);
      const base = g.createLinearGradient(0, 480, 0, 1220);
      base.addColorStop(0, "#1e2860"); base.addColorStop(0.5, "#171d4b"); base.addColorStop(1, "#111539");
      g.fillStyle = base; g.fillRect(BODY.x, BODY.y, BODY.w, BODY.h);
      const f1 = (y) => 1 - smooth((y - 830) / 130), f3 = (y) => smooth((y - 880) / 120), f4 = (y) => smooth((y - 1030) / 110);
      glow(g, 372, 510, 480, 970, (y) => f1(y)); dots(g, 372, 510, 482, 970, 1, (x, y) => f1(y + (510 - x) * 0.4));
      dots(g, 650, 752, 500, 900, 1, (x, y) => (back ? 1 - smooth((y - 760) / 120) : y < slashY(x) - 22 ? 1 : 0));
      glow(g, 510, 649, 860, 1234, f3); dots(g, 510, 649, 830, 1234, 1, (x, y) => (back ? smooth((y - 900 + (x - 510) * 0.5) / 90) : y > slashY(x) + 24 ? 1 : 0));
      glow(g, 300, 384, 1040, 1234, f4); dots(g, 300, 384, 1030, 1234, 1, (x, y) => f4(y));
      if (back) {
        flag(g, 512, 566, 42); jerseyName(g, 512, 646, NAME, 262); number24(g, 508, 778, 226, "#171d4b");
      } else {
        // white slash, cooling to blue as it fades into the cloth
        const l = g.createLinearGradient(SLASH.x1, SLASH.y1, SLASH.x2, SLASH.y2);
        l.addColorStop(0, "#fff"); l.addColorStop(0.5, "#eef2fa"); l.addColorStop(0.76, "#7d9fd0"); l.addColorStop(1, "rgba(38,58,120,0)");
        g.strokeStyle = l; g.lineWidth = 27; g.beginPath(); g.moveTo(SLASH.x1 + 30, SLASH.y1 - 29); g.lineTo(SLASH.x2, SLASH.y2); g.stroke();
        boltLogo(g, 418, 662, 44, "#fff"); clubLogo(g, 608, 662, 92);
        g.save(); g.translate(640, 1138); g.rotate(-0.07); // maker's label
        g.fillStyle = "#f4f6fb"; g.beginPath(); g.roundRect(-25, -17, 50, 34, 4); g.fill();
        g.strokeStyle = "#1a2150"; g.lineWidth = 1.4; g.strokeRect(-21, -13, 42, 19);
        g.beginPath(); g.moveTo(0, -11); g.lineTo(0, 4); g.stroke(); g.beginPath(); g.arc(-10, -4, 4.4, 0, 7); g.fillStyle = "#d83330"; g.fill();
        boltLogo(g, 11, -3.4, 13, "#1a2150"); g.fillStyle = "#1a2150"; g.fillRect(-19, 9, 38, 1.8); g.fillRect(-11, 12.6, 22, 1.8); g.restore();
      }
      const edge = g.createLinearGradient(300, 0, 724, 0); // the body turns away at the sides
      edge.addColorStop(0, "rgba(6,8,28,0.5)"); edge.addColorStop(0.16, "rgba(6,8,28,0)"); edge.addColorStop(0.84, "rgba(6,8,28,0)"); edge.addColorStop(1, "rgba(6,8,28,0.5)");
      g.fillStyle = edge; g.fillRect(BODY.x, 760, BODY.w, 500);
    });
    const arm = (out) => sheet(ARM.w, ARM.h, k, (g) => { // along the arm: shoulder at the left, cuff at the right
      g.translate(0, ARM.h / 2);
      g.fillStyle = "#1a2256"; g.fillRect(0, -64, ARM.w, 128);
      const edgeX = (y) => 88 + (y * out + 12) * 0.72, zone = (x, y) => (y * out > -12 && x > edgeX(y) ? 1 : 0);
      g.save(); g.beginPath(); g.moveTo(edgeX(-12 * out), -12 * out); g.lineTo(edgeX(64 * out), 64 * out); g.lineTo(160, 64 * out); g.lineTo(160, -12 * out); g.closePath(); g.clip();
      const l = g.createLinearGradient(0, -12 * out, 0, 64 * out); l.addColorStop(0, "rgba(140,30,160,0.8)"); l.addColorStop(1, "rgba(44,52,140,0.3)");
      g.fillStyle = l; g.fillRect(0, -64, ARM.w, 128); g.restore();
      let r = 0;
      for (let x = 60; x < 158; x += 6.6, r++) for (let y = -60 + (r % 2 ? 5.4 : 0); y < 62; y += 10.8) if (zone(x, y)) {
        const t = clamp(1 - (y * out + 12) / 76); g.fillStyle = tint(t); g.beginPath(); g.ellipse(x, y, 2 + 1.7 * t, 1.7 + 1.4 * t, 0, 0, 7); g.fill();
      }
      g.fillStyle = "rgba(6,8,28,0.28)"; g.fillRect(0, out > 0 ? -64 : 40, ARM.w, 24); // side away from the light
      g.fillStyle = "#0b0f2c"; g.fillRect(162, -64, 42, 128);
      g.fillStyle = "rgba(196,210,255,0.55)"; g.fillRect(160.6, -64, 1.6, 128);
      g.save(); g.translate(181, 0); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#eef2ff"; g.font = "700 8.6px Montserrat, sans-serif"; g.fillText("PARAGON.U TABLE TENNIS CLUB", 0, 0); g.restore();
    });
    const shorts = () => sheet(370, 150, k, (g) => { g.translate(-330, -1280); clubLogo(g, 392, 1366, 84); number24(g, 630, 1330, 74); boltLogo(g, 634, 1388, 34, "#f3f5fb"); });
    const make = { front: () => panel(false), back: () => panel(true), armL: () => arm(1), armR: () => arm(-1), shorts }, done = {};
    tex = { names: Object.keys(make), has: (name) => name in done };
    for (const name in make) Object.defineProperty(tex, name, { get: () => done[name] || (done[name] = make[name]()) });
    return tex;
  }
  document.fonts?.load?.("700 20px Montserrat").then(() => { tex = null; if (worn === "kit") wake(); });

  function lay(img, y0, y1) { // the print, row by row, along the bend of the body
    const step = 16, r = texK, from = Math.max(BODY.y, y0), end = Math.min(BODY.y + BODY.h, y1);
    for (let y = from; y < end; y += step) {
      const h = Math.min(step, end - y);
      inner(BODY.x, y); const x0 = wx, top = wy;
      inner(BODY.x + BODY.w, y); const x1 = wx;
      inner(BODY.x, y + h);
      ctx.drawImage(img, 0, (y - BODY.y) * r, img.width, Math.min(h * r + 1, img.height - (y - BODY.y) * r), x0, top, x1 - x0, wy - top + 0.9);
    }
  }
  function kitBody() {
    makeKit();
    if (visibleTo > 1140) {
      const g = rim(330, 700);
      if (visibleTo > 1400) fill(J.legs, SKIN);
      fill(J.shorts, g); fill(J.shorts, "#161c46", (x, y) => { wx = 512 + (x - 512) * 0.965; wy = y - 3; });
      line(J.shortsHem, "rgba(196,210,255,0.4)", 1.6);
      if (visibleTo > 1290 && view === "front") ctx.drawImage(tex.shorts, 330, 1280, 370, 150);
    }
    const g = rim(262, 762);
    if (view === "back") {
      fill(J.backShape, g, body);
      ctx.save(); ctx.beginPath(); add(J.backShape, inner); ctx.clip(); lay(tex.back, 470, 1234); fill(J.backFolds, "rgba(5,7,26,0.3)", inner); ctx.restore();
      ctx.setLineDash([7, 5]); line(J.hem, "rgba(196,210,255,0.4)", 1.6, inner); ctx.setLineDash([]);
      fill(J.backNeck, SKIN, body);
      ctx.save(); headSpace(); ctx.translate(0, 10); fill(J.skull, SKIN); ctx.restore();
      ctx.save(); ctx.beginPath(); add(J.backNeck, body); ctx.clip();
      fill(J.neckSoft, "#f4ae80", body); fill(J.neckShade, SHADE, body);
      ctx.save(); headSpace(); ctx.translate(3, 24); fill(J.hairBack, SHADE, hairWarp); ctx.restore(); // shadow of his hair
      ctx.lineCap = "round"; line(J.neckLight, "#ffe0bf", 3.5, body);
      ctx.restore(); collar();
      return;
    }
    fill(J.shape, g, body);
    ctx.save(); ctx.beginPath(); add(J.shape, inner); ctx.clip(); lay(tex.front, 470, 1234); fill(J.folds, "rgba(5,7,26,0.36)", inner); ctx.restore();
    ctx.setLineDash([7, 5]); line(J.hem, "rgba(196,210,255,0.4)", 1.6, inner); ctx.setLineDash([]);
    fill(J.neck, SKIN, body);
    ctx.save(); ctx.beginPath(); add(J.neck, body); ctx.clip();
    line(J.bones, "#ee9a6b", 3, body);
    headSpace(); ctx.translate(8 - v.yaw * 6, 27 + v.pitch * 4); fill(A.face, SHADE, jaw);
    ctx.restore();
    collar();
  }
  function collar() {
    const back = view === "back";
    fill(back ? J.backCollar : J.collar, "#2a3a78", body); line(back ? J.backCollarEdge : J.collarEdge, "#0e1233", 3, body);
  }
  function shoulder(left) { // the panel runs over the inside of the shoulder
    ctx.save(); ctx.beginPath(); add(left ? J.shoulderL : J.shoulderR, inner); ctx.clip(); lay(view === "back" ? tex.back : tex.front, 518, 760); ctx.restore();
    line(left ? J.seamL : J.seamR, "rgba(8,11,36,0.8)", 2.6, inner);
  }
  function kitArm(j) {
    makeKit();
    const s = j.left ? 1 : -1, { S, E, W, u, f } = j, cu = Math.cos(u), su = Math.sin(u), c = f + (j.h - f) * 0.55;
    const paint = (color, build) => { ctx.beginPath(); build(); ctx.fillStyle = color; ctx.fill(); };
    const skin = (build) => { paint("#ffe0bf", () => build(0, 0, 0)); paint(SHADE, () => build(4 * s, 3, 0)); paint(SKIN, () => build(1.5 * s, 1, 4)); };
    // forearm, with some muscle, up to the wrist
    const tx = W.x + Math.cos(c) * 26, ty = W.y + Math.sin(c) * 26, nx = -Math.sin(f), ny = Math.cos(f), mx = E.x + (W.x - E.x) * 0.38, my = E.y + (W.y - E.y) * 0.38;
    const fore = (x, y, t) => {
      const a = 35 - t, m = 45 - t, b = 28 - t;
      disc(E.x + x, E.y + y, a);
      ctx.moveTo(E.x + x + nx * a, E.y + y + ny * a); ctx.lineTo(E.x + x - nx * a, E.y + y - ny * a);
      ctx.quadraticCurveTo(mx + x - nx * m, my + y - ny * m, tx + x - nx * b, ty + y - ny * b); ctx.lineTo(tx + x + nx * b, ty + y + ny * b);
      ctx.quadraticCurveTo(mx + x + nx * m, my + y + ny * m, E.x + x + nx * a, E.y + y + ny * a); ctx.closePath();
    };
    const folded = Math.cos(f - u) < 0.45; // folded: the forearm lies over the sleeve; straight: one smooth arm
    skin((x, y, t) => { capsule(S.x + x, S.y + y, E.x + x, E.y + y, 42 - t, 35 - t); disc(E.x + x, E.y + y, 35 - t); if (!folded) fore(x, y, t); });
    // short sleeve, over the arm
    const ul = Math.hypot(E.x - S.x, E.y - S.y), len = Math.min(192, ul * 0.66);
    const px = S.x + cu * len, py = S.y + su * len;
    paint(SHADE, () => capsule(px, py, px + cu * 15, py + su * 15, 38, 37));
    const sleeve = (x, y) => {
      disc(S.x + x, S.y + y, 50);
      ctx.moveTo(S.x + x + su * 50, S.y + y - cu * 50); ctx.lineTo(px + x + su * 57, py + y - cu * 57); // wound like the disc, so they merge
      ctx.quadraticCurveTo(px + x + cu * 13, py + y + su * 13, px + x - su * 57, py + y + cu * 57); ctx.lineTo(S.x + x - su * 50, S.y + y + cu * 50); ctx.closePath();
    };
    paint(j.left ? BLUE : ORANGE, () => sleeve(0, 0));
    ctx.save(); ctx.beginPath(); sleeve(RIM_X * s * 0.9, RIM_Y * 0.9); ctx.clip();
    ctx.translate(S.x + RIM_X * s * 0.9, S.y + RIM_Y * 0.9); ctx.rotate(u);
    ctx.fillStyle = "#1a2256"; ctx.fillRect(-60, -64, 62, 128); ctx.scale(len / 190, 1); ctx.drawImage(j.left ? tex.armL : tex.armR, 0, -64, ARM.w, ARM.h);
    ctx.restore();
    shoulder(j.left);
    collar();
    if (folded) skin(fore);
    if (folded) { // crease inside the elbow
      const a = Math.atan2(su - Math.sin(f), cu - Math.cos(f)) + Math.PI;
      ctx.beginPath(); ctx.moveTo(E.x + Math.cos(a) * 30, E.y + Math.sin(a) * 30); ctx.lineTo(E.x + Math.cos(a) * 9, E.y + Math.sin(a) * 9); ctx.strokeStyle = SHADE; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke();
    }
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

  /* The hair has about two thousand points, so this is the busiest code here. hairWarp below says how a
     point moves; strands() works out the parts that never change once per point, and a frame only adds up. */
  const N = 11; // x, y, yaw, swing, sway cos/sin, gust cos/sin, spread, pitch, lift
  function strands(paths) {
    if (paths.ready) return paths.ready;
    return paths.ready = paths.map((p) => {
      const o = new Float64Array(p.length / 2 * N);
      for (let i = 0, j = 0; i < p.length; i += 2, j += N) {
        const x = p[i], y = p[i + 1], t = clamp((y - 88) / 185), k = t * Math.sqrt(t), out = Math.abs(x - 512) / 180, a = y * 0.021 + (x > 512 ? 1.4 : 0), b = x * 0.03 + y * 0.02;
        o[j] = x; o[j + 1] = y; o[j + 2] = 4 + 5 * t; o[j + 3] = k; o[j + 4] = k * Math.cos(a); o[j + 5] = k * Math.sin(a); o[j + 6] = k * Math.cos(b); o[j + 7] = k * Math.sin(b);
        o[j + 8] = (x - 512) * 0.035 * k; o[j + 9] = 6 * t; o[j + 10] = k * out;
      }
      return o;
    });
  }
  function hairPath(paths) { // a Path2D of these traced paths as the hair stands right now
    const yaw = v.yaw, swing = v.hairX * 9, s1 = alive * 1.7 * Math.sin(T * 1.9), c1 = alive * 1.7 * Math.cos(T * 1.9), pitch = v.pitch, l1 = v.hairY * 3.5, gale = Math.abs(wind), l2 = v.hairY * 7 - gale * 9;
    const s2 = wind * 3.4 * Math.sin(T * 13), c2 = wind * 3.4 * Math.cos(T * 13), out = new Path2D();
    for (const o of strands(paths)) {
      let ax = 0, ay = 0, bx = 0, by = 0;
      for (let j = 0, n = 0; j < o.length; j += N, n++) {
        const x = o[j] + yaw * o[j + 2] + swing * o[j + 3] + s1 * o[j + 4] + c1 * o[j + 5] + (wind ? s2 * o[j + 6] + c2 * o[j + 7] + gale * o[j + 8] : 0);
        const y = o[j + 1] + pitch * o[j + 9] + l1 * o[j + 3] + l2 * o[j + 10];
        if (!n) out.moveTo(x, y);
        else if (n % 3 === 1) { ax = x; ay = y; } else if (n % 3 === 2) { bx = x; by = y; } else out.bezierCurveTo(ax, ay, bx, by, x, y);
      }
      out.closePath();
    }
    return out;
  }
  function hair(from = 0) { for (let i = from; i < RIG.hair.length; i++) { ctx.fillStyle = RIG.hair[i][0]; ctx.fill(i ? hairPath(RIG.hair[i][1]) : crown, "evenodd"); } }
  let crown = null; // the main shape, used for the fringe's shadow and for the hair itself
  const hairWarp = (x, y) => { // roots stay, tips swing; the outer locks breathe on their own
    const t = clamp((y - 88) / 185), k = t * Math.sqrt(t), out = Math.abs(x - 512) / 180;
    const sway = alive * Math.sin(T * 1.9 + y * 0.021 + (x > 512 ? 1.4 : 0)) * 1.7;
    const gust = wind * Math.sin(T * 13 + x * 0.03 + y * 0.02) * 3.4;
    wx = x + v.yaw * (4 + 5 * t) + (v.hairX * 9 + sway + gust) * k + (x - 512) * Math.abs(wind) * 0.035 * k;
    wy = y + v.pitch * 6 * t + v.hairY * 7 * k * (0.5 + out) - Math.abs(wind) * 9 * k * out;
  };
  function drawHeadBack() { // straight from behind; when he turns his head, everything on it slides the other way
    ctx.save();
    headSpace(); ctx.translate(0, 10);
    const side = (dx, draw) => { ctx.save(); ctx.translate(-v.yaw * dx, v.pitch * dx * 0.5); draw(); ctx.restore(); };
    side(6, () => {
      for (const [ear, back] of [[J.ear, J.earBack], [J.earR, J.earBackR]]) { fill(ear, SKIN); fill(back, SHADE); }
    });
    fill(J.hairBack, "#262436", hairWarp); ctx.fill(hairPath(RIG.hair[0][1]), "evenodd");
    side(11, () => { fill(J.shine, "#3a3753", hairWarp); fill(J.locks, "#14131f", hairWarp); });
    hair(2); // the same edge light as from the front
    ctx.restore();
  }
  let capImg = null;
  function drawHead() {
    const since = now - blinkAt, bl = since < 130 * blinks + 40 ? Math.sin(clamp((since % 150) / 140) * Math.PI) : 0;
    ctx.save();
    headSpace();
    part(-0.35, () => { fill(A.ear, SKIN); fill(A.earIn, "#e9865b"); fill(A.earR, SKIN); fill(A.earInR, "#e9865b"); }, -0.1);
    fill(A.face, SKIN, jaw);
    ctx.save(); // the fringe shades the forehead
    ctx.beginPath(); add(A.face, jaw); ctx.clip(); ctx.translate(2.5, 5);
    crown = hairPath(RIG.hair[0][1]); ctx.fillStyle = SHADE; ctx.fill(crown, "evenodd");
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
    hair();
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

  /* ---------- changing clothes: cloud, bubbles, sparkles, then dust to brush off ----------
     The cloud follows the clock, not his pose, so the clothes always change even if a
     scroll interrupts him. Dust is a small particle system; settled specks sit on his
     shoulders and chest until a hand passes over them. */
  const SWAP = 0.92, BURST = 1.12; // seconds: fully hidden, then pop
  let fx = null, dust = [], specks = [], palm = { L: null, R: null };
  const rnd = (a, b) => a + Math.random() * (b - a);
  function cloud(turning) {
    const puffs = [], bubbles = [], stars = [];
    for (let row = 0; row < 8; row++) for (let i = 0; i < 6; i++) { // rows of puffs, wide enough to hide elbows
      const y = 566 + row * 122 + rnd(-22, 22), wide = 236 + Math.sin(clamp(row / 7) * Math.PI) * 96 + (turning ? 36 : 0), x = 512 + (i / 5 * 2 - 1) * wide + rnd(-20, 20);
      const a = Math.atan2(y - 880, x - 512);
      puffs.push({ x, y, r: rnd(88, 128) - (row === 0 ? 22 : 0), at: (7 - row) * 0.055 + rnd(0, 0.12), a, far: rnd(120, 230), late: rnd(0, 0.14), w: rnd(0, 6) });
    }
    // turning round has to hide his head as well
    if (turning) for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
      const y = 112 + row * 118 + rnd(-16, 16), x = 512 + (i / 3 * 2 - 1) * 158 + rnd(-14, 14);
      puffs.push({ x, y, r: rnd(98, 122), at: 0.3 + (3 - row) * 0.05 + rnd(0, 0.08), a: Math.atan2(y - 330, x - 512), far: rnd(120, 210), late: rnd(0, 0.14), w: rnd(0, 6) });
    }
    puffs.sort((p, q) => p.y - q.y);
    for (let i = 0; i < (turning ? 34 : 20); i++) bubbles.push({ x: 512 + rnd(-330, 330), y: rnd(turning ? 260 : 620, 1240), r: rnd(9, 34), at: rnd(0.15, 1.75), life: rnd(1.3, 2.4), up: rnd(150, 300), w: rnd(0, 6), hue: i % 3 });
    for (let i = 0; i < 18; i++) stars.push({ x: 512 + rnd(-400, 400), y: rnd(300, 1150), r: rnd(16, 42), at: i < 6 ? rnd(0.2, 0.9) : BURST + rnd(0, 0.75), life: rnd(0.45, 0.8), c: ["#fff", "#daff3e", "#ffb054", "#9fd4ff"][i % 4] });
    return { puffs, bubbles, stars };
  }
  function change(name) {
    if (fx && fx.to && !fx.swapped) return false;
    if (name === wear) return false;
    if (name === "kit") { const t = makeKit(); for (const part of ["front", "armL", "armR", "shorts"]) t[part]; } // paint what is still missing now, not in the middle of the cloud
    if (calm() || !started) { wear = name; fx = null; specks = []; dust = []; settleSide(); aim(); draw(); return true; }
    fx = { to: name, t: 0, swapped: false, popped: false, ...cloud(false) };
    dust = []; specks = [];
    act("change", true);
    touchedAt = performance.now();
    return true;
  }
  function puffDust(x, y, n, vx, vy, spread, big) {
    for (let i = 0; i < n && dust.length < 150; i++) dust.push({ x: x + rnd(-14, 14), y: y + rnd(-14, 14), vx: vx + rnd(-spread, spread), vy: vy + rnd(-spread, spread), r: big ? rnd(12, 26) : rnd(2.5, 7), life: 0, end: big ? rnd(0.5, 0.95) : rnd(0.9, 2), big, w: rnd(0, 6) });
  }
  function settle() { // where dust lands: both shoulders, chest, a little on the hair
    const put = (n, x0, x1, y) => { for (let i = 0; i < n; i++) { const x = rnd(x0, x1); specks.push({ x, y: y(x) + rnd(0, 34), r: rnd(3.5, 8.5), on: 0, wait: rnd(0, 0.55), side: x < 512 ? "R" : "L" }); } };
    put(13, 262, 412, (x) => 528 + (412 - x) * 0.42); put(13, 612, 762, (x) => 528 + (x - 612) * 0.42); put(9, 380, 644, () => 690);
  }
  function stepFx(dt) {
    if (fx) {
      fx.t += dt * (fx.to ? 1 : 1.6); // turning is quicker than dressing
      if (!fx.swapped && fx.t >= SWAP) {
        fx.swapped = true;
        if (fx.to) { wear = worn = fx.to; wearers.forEach((fn) => fn(wear)); }
        else { settleSide(); aim(); } // hidden by the cloud: the other side, and the pose that goes with it
      }
      if (!fx.popped && fx.t >= BURST) {
        fx.popped = true;
        for (let i = 0; i < (fx.to ? 70 : 26); i++) { const a = rnd(0, 6.28), q = rnd(120, 460); puffDust(512 + Math.cos(a) * rnd(60, 230), 860 + Math.sin(a) * rnd(60, 280), 1, Math.cos(a) * q, Math.sin(a) * q - 60, 30, i % 4 === 0); }
        if (fx.to) settle();
      }
      if (fx.t > 4.2) fx = null;
    }
    for (const d of dust) { // drag, a lazy fall, a little swirl
      d.life += dt; const k = Math.exp(-dt * (d.big ? 3.4 : 2.3));
      d.vx *= k; d.vy = d.vy * k + (d.big ? -14 : 62) * dt;
      d.x += (d.vx + Math.sin(d.life * 4 + d.w) * 16) * dt; d.y += d.vy * dt;
    }
    dust = dust.filter((d) => d.life < d.end);
    if (!specks.length) { palm.L = palm.R = null; return; }
    for (const q of specks) { q.wait -= dt; if (q.wait < 0) q.on = Math.min(1, q.on + dt * 5); q.age = (q.age || 0) + dt; }
    const wiping = { L: v.brushL > 0.4, R: v.brushR > 0.4 };
    for (const side of ["L", "R"]) {
      const j = joints[side];
      if (!wiping[side] || !j) { palm[side] = null; continue; }
      const x = j.W.x + Math.cos(j.h) * 128, y = j.W.y + Math.sin(j.h) * 128, was = palm[side];
      palm[side] = { x, y };
      if (!was) continue;
      const vx = (x - was.x) / dt, vy = (y - was.y) / dt, speed = Math.hypot(vx, vy);
      if (speed < 110) continue;
      const before = specks.length;
      specks = specks.filter((q) => { // a stroke only clears what it reaches, so it takes a few
        if (q.on < 1 || Math.hypot(q.x - x, q.y - y) > 112 || Math.random() > dt * 9) return true;
        puffDust(q.x, q.y, 2, clamp(vx, -260, 260) * 0.7, -70 + clamp(vy, -160, 160) * 0.4, 46, false);
        return false;
      });
      if (specks.length < before && Math.random() < 0.6) puffDust(x + Math.sign(vx) * 40, y - 10, 1, clamp(vx, -200, 200) * 0.5, -60, 24, true);
    }
    // whatever is left falls off as he claps, or by itself
    if ((!over || (v.brushL > 0.4 && v.brushR > 0.4)) && specks.length) specks = specks.filter((q) => { if (q.age < 2.6 || Math.random() > dt * 7) return true; puffDust(q.x, q.y, 1, 0, 40, 20, false); return false; });
  }
  function star(x, y, r, turn) {
    ctx.moveTo(x + Math.cos(turn) * r, y + Math.sin(turn) * r);
    for (let i = 1; i <= 4; i++) { const a = turn + i * Math.PI / 2, m = a - Math.PI / 4; ctx.quadraticCurveTo(x + Math.cos(m) * r * 0.12, y + Math.sin(m) * r * 0.12, x + Math.cos(a) * r, y + Math.sin(a) * r); }
  }
  function drawFx() {
    for (const q of specks) if (q.on > 0) { // specks ride on his clothes
      body(q.x, q.y - (1 - q.on) * 60);
      ctx.globalAlpha = q.on * 0.95; ctx.fillStyle = "#aebfe6"; ctx.beginPath(); disc(wx + 1, wy + 2, q.r); ctx.fill();
      ctx.fillStyle = "#f4f7ff"; ctx.beginPath(); disc(wx, wy, q.r); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (fx) {
      const t = fx.t;
      if (t < BURST + 0.75) for (const p of fx.puffs) {
        const grow = clamp((t - p.at) / 0.42), pop = 1 - Math.pow(1 - grow, 3) * Math.cos(grow * 7), out = clamp((t - BURST - p.late) / 0.5);
        if (grow <= 0 || out >= 1) continue;
        const fly = 1 - Math.pow(1 - out, 2.4), r = p.r * Math.max(0, pop) * (1 + Math.sin(t * 9 + p.w) * 0.05) * (1 + fly * 0.18) * (1 - Math.pow(out, 3));
        const rise = (1 - grow) * 90, x = clamp(p.x + Math.cos(p.a) * p.far * fly + Math.sin(t * 5 + p.w) * 7, BOX.x + r + 6, BOX.x + BOX.w - r - 6), y = Math.max(p.y + Math.sin(p.a) * p.far * fly * 0.8 + rise - fly * 40, BOX.y + r + 6);
        ctx.globalAlpha = 1 - Math.pow(out, 2);
        ctx.beginPath(); disc(x, y, r); ctx.fillStyle = x < 512 ? "#a9c8ff" : "#ffd2a8"; ctx.fill(); // lit like him: blue left, orange right
        ctx.beginPath(); disc(x + (x < 512 ? 4 : -4), y + 2, r * 0.965); ctx.fillStyle = "#cddcfb"; ctx.fill();
        ctx.beginPath(); disc(x + (x < 512 ? 3 : -3), y - r * 0.1, r * 0.87); ctx.fillStyle = "#fff"; ctx.fill();
      }
      for (const b of fx.bubbles) {
        const q = (t - b.at) / b.life;
        if (q <= 0 || q >= 1.08) continue;
        const x = b.x + Math.sin(t * 2.6 + b.w) * 22, y = b.y - b.up * (t - b.at), r = b.r * Math.min(1, q * 7), clear = clamp((y - r - BOX.y - 2) / 70); // gone before the edge of the canvas
        if (!clear) continue;
        if (q < 1) {
          ctx.globalAlpha = 0.95 * clear; ctx.beginPath(); disc(x, y, r); ctx.fillStyle = "rgba(190,220,255,0.16)"; ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 2.2; ctx.stroke();
          ctx.lineWidth = Math.max(2, r * 0.13); ctx.lineCap = "round";
          ctx.strokeStyle = ["#b58cff", "#7cc6ff", "#daff3e"][b.hue]; ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0.3, 1.5); ctx.stroke();
          ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, r * 0.7, 3.5, 4.4); ctx.stroke();
        } else { // pop
          const o = (q - 1) / 0.08; ctx.globalAlpha = (1 - o) * clear; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.4; ctx.beginPath();
          for (let i = 0; i < 7; i++) { const a = i * 0.9; ctx.moveTo(x + Math.cos(a) * r * (1 + o * 0.3), y + Math.sin(a) * r * (1 + o * 0.3)); ctx.lineTo(x + Math.cos(a) * r * (1.25 + o * 0.5), y + Math.sin(a) * r * (1.25 + o * 0.5)); }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      for (const p of fx.stars) {
        const q = (t - p.at) / p.life;
        if (q <= 0 || q >= 1) continue;
        ctx.beginPath(); star(p.x, p.y, p.r * Math.sin(q * Math.PI), q * 1.2); ctx.fillStyle = p.c; ctx.fill();
      }
    }
    for (const d of dust) {
      const q = d.life / d.end;
      ctx.globalAlpha = (d.big ? 0.5 : 0.95) * (1 - q * q); ctx.fillStyle = d.big ? "#e6edff" : "#fff";
      ctx.beginPath(); disc(d.x, d.y, d.r * (d.big ? 0.6 + q * 1.1 : 1 - q * 0.5)); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  const wearers = new Set();

  /* ---------- front and back ----------
     Only the jersey has a back worth showing. When a scroll reaches (or leaves) the Number 24
     section he turns round inside a cloud of bubbles; in the suit he keeps facing front. */
  const FADE = 0.24, CLEAR = 1.9; // CLEAR: the cloud has gone, so he may turn again
  let ghost = null;
  const sceneOf = (id) => (SCENES[id].view !== "back" || (wear === "kit" && !(fx && fx.to)) ? SCENES[id] : SCENES.playerSuit);
  const sideOf = (scene) => scene.view || "front";
  function settleSide() { base = sceneOf(section); view = sideOf(base); if (!(fx && fx.to)) worn = wear; ghost = null; }
  function follow() { // bring his side and pose in line with the section on screen
    if (fx && !fx.to && !fx.swapped) return; // the cloud will do it
    const next = sceneOf(section);
    if (sideOf(next) === view) { if (next !== base) { base = next; aim(); } return; }
    if (calm()) { settleSide(); aim(); return; }
    if (fx && fx.to) { // changing clothes while his back is turned: a short dissolve to the front, the cloud is already coming
      const c = document.createElement("canvas");
      c.width = canvas.width; c.height = canvas.height; c.getContext("2d").drawImage(canvas, 0, 0);
      settleSide(); aim(); ghost = { c, t: 0 }; return;
    }
    if (fx && fx.t < CLEAR) return;
    const left = fx ? fx.bubbles.map((b) => ({ ...b, at: b.at - fx.t })) : []; // bubbles still in the air stay there
    makeKit()[sideOf(next)];
    fx = { to: null, t: 0, swapped: false, popped: false, ...cloud(true) };
    fx.bubbles.push(...left);
    touchedAt = performance.now(); wake(1200);
  }
  function stepSide(dt) {
    if (ghost && (ghost.t += dt / FADE) >= 1) ghost = null;
    follow();
  }
  function drawGhost() {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 - smooth(ghost.t); ctx.drawImage(ghost.c, 0, 0, canvas.width, canvas.height); ctx.restore();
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
    const kitted = worn === "kit", sleeve = kitted ? kitArm : drawSleeve;
    if (kitted) kitBody(); else drawBody();
    if (view === "back") drawHeadBack(); else drawHead();
    // arms last; when crossed, his left hand rests on top of the other sleeve
    const top = r.hand.shape === "arm";
    sleeve(r);
    if (!top) drawHand(r);
    // hand first would hide under the cuff's own sleeve, so: sleeve, then hand and cuff
    sleeve(l); drawHand(l);
    if (top) drawHand(r);
    if (fx || dust.length || specks.length) drawFx();
    if (visibleTo > 1290) { // no hard edge at the knees
      ctx.setTransform(k, 0, 0, k, -BOX.x * k, -BOX.y * k);
      if (!knees) { knees = ctx.createLinearGradient(0, 1290, 0, 1500); knees.addColorStop(0, "rgba(0,0,0,0)"); knees.addColorStop(1, "#000"); }
      ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = knees; ctx.fillRect(BOX.x, 1290, BOX.w, 320); ctx.globalCompositeOperation = "source-over";
    }
    if (ghost) drawGhost();
  }

  /* ---------- frame loop ---------- */
  let raf = 0, lastTs = 0, lastDraw = 0, awakeUntil = 0, cost = 0, scrolledAt = -1e9, holdTimer = 0;
  function wake(ms = 900) {
    awakeUntil = Math.max(awakeUntil, performance.now() + ms);
    if (nap) { clearTimeout(nap); nap = 0; raf = requestAnimationFrame(frame); }
    if (!raf && started) { lastTs = 0; raf = requestAnimationFrame(frame); }
  }
  let nap = 0;
  function rest(ms) { nap = setTimeout(() => { nap = 0; raf = requestAnimationFrame(frame); }, ms); }
  function frame(ts) {
    raf = 0;
    now = performance.now();
    const magic = fx || dust.length || specks.length || ghost, busy = now < awakeUntil || over || magic;
    const phone = small(), hidden = !onScreen() && !magic, moving = phone && now - scrolledAt < 160;
    // phones: behind the cards he waits until the scroll has settled, so scrolling has the phone to itself
    if (hidden && moving) { clearTimeout(holdTimer); holdTimer = setTimeout(wake, 180, 700); return; }
    // idle, behind phone content, while a phone scrolls, or on a slow phone: draw every other frame. Never above 60 a second.
    if (ts - lastDraw < (!busy || hidden || moving || (phone && slow) ? 30 : 10)) { raf = requestAnimationFrame(frame); return; }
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
    if (magic) stepFx(dt);
    stepSide(dt);
    if (v.zoom !== zoomed) place();
    draw();
    cost = cost * 0.9 + (performance.now() - now) * 0.1;
    if (energy > 0.05 || v.wave > 0.02) awakeUntil = Math.max(awakeUntil, now + 120);
    if (busy || energy > 0.004 || alive > 0 || wind || now - blinkAt < 500) {
      if (busy && !hidden && !moving && !(phone && slow)) raf = requestAnimationFrame(frame); else rest(18); // the next drawing is two frames away
    }
  }

  /* ---------- camera: the canvas itself moves on the compositor, no redraw ---------- */
  const BOX = { x: -30, y: -110, w: 1084, h: 1646 };
  let W = 1, H = 1, cover = 1, zBase = 1, k = 1, visibleTo = 1536, progress = 0, camX = 0, camY = 0, zoomed = 1;
  const stage = $("stage");
  let slow = 0, sizedFor = 0; // 0: fine, 1 and 2: this phone drops frames, so fewer pixels and half the frames
  const zoomAt = (p) => Math.min(0.84 + 0.055 * smooth(p), W / H * 900 / 895);
  function place() {
    const aspect = W / H, z = zoomAt(progress), s = cover * z;
    const fy = 541 + 13 * smooth(progress) + 118 * (1 - smooth((aspect - 0.55) / 0.45));
    const q = zoomed = v.zoom; // a scene can step closer, about the middle of his chest
    const x = W / 2 + s * q * (430 + 0.74 * BOX.x - 800) + camX, y = H / 2 + s * (158 + 0.74 * 520 - fy) + s * q * 0.74 * (BOX.y - 520) + camY;
    const at = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${(z / zBase * q).toFixed(4)})`;
    if (at !== placed) canvas.style.transform = placed = at;
    head.x = x + s * q * 0.74 * (512 - BOX.x); head.y = y + s * q * 0.74 * (300 - BOX.y); head.r = s * q * 0.74 * 200;
    return y;
  }
  let placed = "";
  const head = { x: 0, y: 0, r: 1 };
  function resize() {
    const w = innerWidth, h = stage ? stage.offsetHeight : innerHeight;
    if (w === W && h === H && slow === sizedFor) return;
    W = w; H = h; sizedFor = slow;
    cover = Math.max(W / 1600, H / 900);
    zBase = zoomAt(1);
    const y = place(), scale = cover * zBase * 0.74, dpr = Math.min(devicePixelRatio || 1, W < 900 ? [2.3, 1.7, 1.4][slow] : 2);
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
    section = id;
    clearTimeout(actTimer); over = null; // acts give way at once; the springs carry on from here
    if (id === "education" && !capImg) { capImg = new Image(); capImg.onload = () => wake(); capImg.src = "assets/props/gradcap.webp"; }
    touchedAt = Math.max(touchedAt, performance.now() - 14000);
    follow(); aim(); planIdle(); wake(1200);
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
  let whoaAt = 0, lastTop = 0;
  function scroll(p, speed, x, y, top) {
    progress = p; camX = x; camY = y;
    place(); pickSection(top);
    if (top !== lastTop) { lastTop = top; scrolledAt = performance.now(); }
    if (Math.abs(speed) > 60 && !calm() && onScreen()) {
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
    try { if (localStorage.getItem("outfit") === "kit") wear = "kit"; } catch (e) {}
    measure();
    clearTimeout(sectionTimer);
    section = SCENES[want] ? want : "hero"; settleSide();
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
    // paint the jersey's print while nothing is happening, so the first turn doesn't stutter
    const idle = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 5000 }) : (fn) => setTimeout(fn, 120);
    const early = () => { // one piece at a time, and never during a scroll
      if (performance.now() - scrolledAt < 400) { setTimeout(early, 500); return; }
      const t = makeKit(), next = t.names.find((name) => !t.has(name));
      if (next) { t[next]; setTimeout(idle, 60, early); }
    };
    addEventListener("load", () => setTimeout(idle, 1800, early), { once: true });
    if (section === "hero") setTimeout(() => section === "hero" && act("hello"), 700);
    listeners.forEach((fn) => fn(section));
  }

  window.Toon = {
    start, scroll, pointer, measure, play: (name) => act(name, true), onScene: (fn) => listeners.add(fn),
    // clothes: Toon.wear("kit") puts the jersey on with the cloud, Toon.wear("suit") takes it off
    wear: (name) => change(name), get outfit() { return fx && fx.to && !fx.swapped ? fx.to : wear; }, onWear: (fn) => wearers.add(fn),
    slower: () => { if (slow < 2) { slow++; resize(); wake(); } return slow; }, // motion.js calls this when frames keep coming late
    _wear: (name) => { wear = worn = name; settleSide(); draw(); },
    _go: (id) => { clearTimeout(sectionTimer); want = id; setSection(id); },
    _freeze: (id, name) => { // for still checks: settle in a pose without animation
      clearTimeout(actTimer); clearTimeout(idleTimer); clearTimeout(blinkTimer); fx = null; section = id; over = name || null; settleSide(); aim();
      for (const key of KEYS) { v[key] = to[key]; vel[key] = 0; }
      const s = { ...base, ...(over || {}) }; handL = L[s.l]; handR = R[s.r]; nextL = nextR = null; v.popL = v.popR = 1;
      cancelAnimationFrame(raf); clearTimeout(nap); raf = nap = 0; draw();
    },
    _state: () => ({ section, over, fx: fx ? (fx.to ? "clothes" : "turn") : false, view, worn, fading: !!ghost, dust: dust.length + specks.length, busy: !!(raf || nap), alive: +alive.toFixed(2), cost: +cost.toFixed(2), px: [canvas.width, canvas.height], v }),
  };
})();
