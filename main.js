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
  // idle gesture layered on top of the scroll pose: 0 = none, 1 = glasses, 2 = comb, 3 = wave, 4 = thumbs-up
  let gesture = 0, gT = 0;
  // gaze follows the mouse: current (gx, gy) eases toward target (tgx, tgy), both -1..1
  let gx = 0, gy = 0, tgx = 0, tgy = 0;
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
  const HS = 1.7, TIP = [20 * HS, -103 * HS];
  const fromTip = (tx, ty, a) => { const [ox, oy] = rot(TIP[0], TIP[1], a); return [tx - ox, ty - oy]; };
  const P = (w, a, curl, point, thumb, bend, lean = 0, tip) => ({ wx: w[0], wy: w[1], a, curl, point, thumb, bend, lean, tw: tip ? 1 : 0, tx: tip ? tip[0] : 0, ty: tip ? tip[1] : 0 });
  const POSE = {
    rest: P([-206, 800], -180, 0.3, 0, 0, 1, 0),
    side: P([-380, 330], -100, 0.2, 0, 0, -1, -1.5),
    present: P([-290, 250], -48, 0, 0, 0, -1, 2),
    wave: P([-196, 34], -8, 0, 0, 0, -1, -3.5),
    comb0: P([-150, -66], 48, 0.15, 0, 0, -1, -2),
    comb1: P([24, -116], 78, 0.25, 0, 0, -1, -1),
    glasses: P(fromTip(-80, 2, 16), 16, 1, 1, 0, -1, -1.5, [-80, 2]),
    think: P([-132, -12], 38, 0.55, 0, 0, -1, -2.5),
    thumb: P([-262, 150], -80, 1, 0, 1, -1, -2),
    point: P([-288, 168], -42, 1, 1, 0, -1, -4),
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

  const SH = [572, 700], L1 = 256, L2 = 236;
  // shoulder piece anchors (torso space): a point on the jacket's shoulder rim and its
  // outward tangent, the jacket's side under the arm, and a point inside the jacket
  const SN = [615, 646], SNT = [-0.885, 0.465], SJ = [537, 772], SI = [646, 742];
  const upperArm = $("upperArm"), foreArm = $("foreArm"), elbowJ = $("elbowJ"), shoulderJ = $("shoulderJ");
  const shRim = $("shRim"), armRim = $("armRim"), armShade = $("armShade"), seam = $("seam"), fold = $("fold"), cuffG = $("cuffG"), handG = $("handG");
  const torso = $("torso");
  const ids = (k) => [0, 1, 2, 3].map((i) => $(k + i));
  const fo = ids("fo"), fs = ids("fs"), ko = ids("ko"), ks = ids("ks");
  const thO = $("thO"), thO2 = $("thO2"), thS = $("thS"), creases = $("creases");
  // pinky -> index: knuckle, length, splay (deg)
  const FK = [[-16, -53], [-6, -58], [5, -60], [16, -57]], FLEN = [34, 45, 50, 45], SPLAY = [-11, -4, 1, 6];
  const f2 = (v) => v.toFixed(1);
  // a tapered limb from A (half-width wa) to B (half-width wb), with a gentle muscle curve
  function limb(A, B, wa, wb, bulge) {
    let nx = B[1] - A[1], ny = A[0] - B[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, wm = (wa + wb) / 2 + bulge;
    return `M${f2(A[0] + nx * wa)} ${f2(A[1] + ny * wa)} Q${f2(mx + nx * wm)} ${f2(my + ny * wm)} ${f2(B[0] + nx * wb)} ${f2(B[1] + ny * wb)}` +
      `L${f2(B[0] - nx * wb)} ${f2(B[1] - ny * wb)} Q${f2(mx - nx * wm)} ${f2(my - ny * wm)} ${f2(A[0] - nx * wa)} ${f2(A[1] - ny * wa)}Z`;
  }

  function drawArm(q, hx, hy, tilt) {
    // wrist target from head space into camera space
    const [rx, ry] = rot(q.wx, q.wy, tilt);
    let W = [hx + rx, hy + ry];
    // two-bone IK; bend can pass through 0 (straight arm) so pose changes stay continuous
    const solve = (W) => {
      const dx = W[0] - SH[0], dy = W[1] - SH[1];
      const d = clamp(Math.hypot(dx, dy), 60, L1 + L2 - 1);
      const b = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
      const ea = Math.atan2(dy, dx) + q.bend * b;
      const E = [SH[0] + L1 * Math.cos(ea), SH[1] + L1 * Math.sin(ea)];
      let ux = W[0] - E[0], uy = W[1] - E[1];
      const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
      const fa = Math.atan2(uy, ux) * 180 / Math.PI + 90;
      let rel = ((q.a + tilt - fa) % 360 + 540) % 360 - 180;
      rel = 40 * Math.tanh(rel / 40);
      return { E, ux, uy, fa, rel, R: [E[0] + ux * L2, E[1] + uy * L2] };
    };
    let k = solve(W);
    // fingertip poses (pushing the glasses): move the wrist so the tip lands on target
    if (q.tw > 0.01) {
      const [gx, gy] = rot(q.tx, q.ty, tilt);
      for (let n = 0; n < 3; n++) {
        const [ox, oy] = rot(TIP[0], TIP[1], k.fa + k.rel);
        W = [W[0] + (hx + gx - ox - k.R[0]) * q.tw, W[1] + (hy + gy - oy - k.R[1]) * q.tw];
        k = solve(W);
      }
    }
    const { E, ux, uy, R, fa, rel } = k;
    // slim tailored sleeve: shoulder cap, upper arm, elbow, forearm narrowing to the hem
    { // the sleeve starts under the shoulder piece, so its root never shows
      const ux0 = E[0] - SH[0], uy0 = E[1] - SH[1], ul0 = Math.hypot(ux0, uy0) || 1;
      upperArm.setAttribute("d", limb([SH[0] + ux0 / ul0 * 26, SH[1] + uy0 / ul0 * 26], E, 33, 27, 2.5));
    }
    foreArm.setAttribute("d", limb(E, R, 27, 26, 1.5));
    elbowJ.setAttribute("cx", f2(E[0])); elbowJ.setAttribute("cy", f2(E[1]));
    // rim light along the edge of the upper arm that faces up/left
    let sx = E[0] - SH[0], sy = E[1] - SH[1]; const sl = Math.hypot(sx, sy) || 1; sx /= sl; sy /= sl;
    const side = sy < 0 ? 1 : -1;
    const n1 = [sy * side, -sx * side];
    armRim.setAttribute("d", `M${f2(SH[0] + sx * 30 + n1[0] * 32)} ${f2(SH[1] + sy * 30 + n1[1] * 32)} L${f2(E[0] - sx * 14 + n1[0] * 25)} ${f2(E[1] - sy * 14 + n1[1] * 25)}`);
    // the opposite edge sits in shadow, from the armpit to the elbow
    armShade.setAttribute("d", `M${f2(SH[0] + sx * 34 - n1[0] * 26)} ${f2(SH[1] + sy * 34 - n1[1] * 26)} L${f2(E[0] - sx * 18 - n1[0] * 20)} ${f2(E[1] - sy * 18 - n1[1] * 20)}`);
    // shoulder piece: from a point N on the jacket's shoulder line, over the top of the
    // shoulder to the sleeve's upper edge (Pt), across the set-in seam to the lower edge
    // (Pl), then back into the jacket (through the armpit when the arm is raised)
    const SD = 42, nx = -sy, ny = sx;
    const ea = [SH[0] + sx * SD + nx * 34, SH[1] + sy * SD + ny * 34], eb = [SH[0] + sx * SD - nx * 34, SH[1] + sy * SD - ny * 34];
    const ang = (P) => Math.atan2(P[1] - SH[1], P[0] - SH[0]) * 180 / Math.PI;
    const aN = ang(SN), dl = (P) => ((aN - ang(P)) % 360 + 360) % 360;
    const [Pt, Pl] = dl(ea) < dl(eb) ? [ea, eb] : [eb, ea];
    const dN = Math.hypot(Pt[0] - SN[0], Pt[1] - SN[1]);
    const vx = SNT[0] + (Pt[0] - SN[0]) / dN, vy = SNT[1] + (Pt[1] - SN[1]) / dN, vl = Math.hypot(vx, vy) || 1;
    const c1 = [SN[0] + vx / vl * dN * 0.38, SN[1] + vy / vl * dN * 0.38], c2 = [Pt[0] - sx * dN * 0.38, Pt[1] - sy * dN * 0.38];
    const top = `M${f2(SN[0])} ${f2(SN[1])} C${f2(c1[0])} ${f2(c1[1])} ${f2(c2[0])} ${f2(c2[1])} ${f2(Pt[0])} ${f2(Pt[1])}`;
    const mq = [(Pt[0] + Pl[0]) / 2 + sx * 12, (Pt[1] + Pl[1]) / 2 + sy * 12];
    const seamD = `Q${f2(mq[0])} ${f2(mq[1])} ${f2(Pl[0])} ${f2(Pl[1])}`;
    const w = clamp((0.35 - sy) / 0.9);
    const U = [Pl[0] + (SJ[0] - Pl[0]) * w, Pl[1] + (SJ[1] - Pl[1]) * w];
    shoulderJ.setAttribute("d", `${top} L${f2(Pt[0])} ${f2(Pt[1])} ${seamD} Q${f2(Pl[0] - sx * 24 * w)} ${f2(Pl[1] - sy * 24 * w + 30 * w)} ${f2(U[0])} ${f2(U[1])} L${f2(SI[0])} ${f2(SI[1])}Z`);
    shRim.setAttribute("d", top);
    seam.setAttribute("d", `M${f2(Pt[0])} ${f2(Pt[1])} ${seamD}`);
    // a crease on the inside of the elbow
    let kx = -sx + ux, ky = -sy + uy; const kl = Math.hypot(kx, ky);
    if (kl > 0.2) {
      kx /= kl; ky /= kl;
      const m = [E[0] + kx * 14, E[1] + ky * 14];
      fold.setAttribute("d", `M${f2(m[0] - ky * 9)} ${f2(m[1] + kx * 9)} Q${f2(m[0] + kx * 5)} ${f2(m[1] + ky * 5)} ${f2(m[0] + ky * 9)} ${f2(m[1] - kx * 9)}`);
    } else fold.setAttribute("d", "");
    // the cuff sits square on the forearm; the hand pivots at the wrist (at most 40 degrees)
    cuffG.setAttribute("transform", `translate(${f2(R[0])} ${f2(R[1])}) rotate(${fa.toFixed(2)})`);
    // thumbs-up turns the wrist: the hand narrows, then shows the back of the fist
    let turnW = Math.cos(Math.PI * clamp(q.thumb));
    turnW = Math.sign(turnW || 1) * Math.max(Math.abs(turnW), 0.25);
    handG.setAttribute("transform", `translate(${f2(R[0])} ${f2(R[1])}) rotate(${(fa + rel).toFixed(2)}) scale(${turnW.toFixed(3)} 1)`);
    if (creases) creases.setAttribute("opacity", (0.7 * (1 - q.curl * 0.6)).toFixed(2));
    // fingers: two joints each; curling shortens the first bone (it turns toward
    // the viewer) and folds the rest back down over the palm, like a real fist
    for (let i = 0; i < 4; i++) {
      const c = i === 3 ? q.curl * (1 - q.point) : q.curl;
      const [x, y] = FK[i], L = FLEN[i];
      const sp = SPLAY[i] * (1 - c * 0.7) * Math.PI / 180;
      const vx = Math.sin(sp), vy = -Math.cos(sp);
      const a1 = L * 0.48 * (1 - c * 0.72), a2 = L * 0.52 * (1 - c);
      const j = [x + vx * a1, y + vy * a1];
      // the outer bones bend slightly toward the middle finger for a relaxed hand
      const bx = vx - 0.06 * Math.sign(x + 1), bl = Math.hypot(bx, vy);
      const t = [j[0] + bx / bl * a2, j[1] + vy / bl * a2];
      const dd = a2 > 0.5 ? `M${x} ${y + 6} L${f2(j[0])} ${f2(j[1])} L${f2(t[0])} ${f2(t[1])}` : `M${x} ${y + 6} L${f2(j[0])} ${f2(j[1])}`;
      fo[i].setAttribute("d", dd); fs[i].setAttribute("d", dd);
      const kd = c > 0.08 ? `M${f2(x - 1)} ${y + 1} L${f2(x - 2)} ${f2(y + 1 + 26 * c)}` : "";
      ko[i].setAttribute("d", kd); ks[i].setAttribute("d", kd);
    }
    // thumb: rests up-right, tucks across a fist, or sticks up for a thumbs-up
    // a thumbs-up points straight up on screen whatever the hand angle (kept on the thumb side)
    let [ex, ey] = rot(0.1, -1, -(fa + rel)); ex = Math.max(ex * Math.sign(turnW), 0.35);
    let tx = 0.62 + (ex - 0.62) * q.thumb, ty = -0.78 + (ey + 0.78) * q.thumb;
    const tuck = q.curl * (1 - q.thumb) * 0.8;
    tx += (-0.8 - tx) * tuck; ty += (-0.45 - ty) * tuck;
    const tl = Math.hypot(tx, ty); tx /= tl; ty /= tl;
    const TL = 36 + 20 * q.thumb, B0 = [17 + 3 * q.thumb, -12 - 22 * q.thumb];
    const M = [B0[0] + tx * TL * 0.55, B0[1] + ty * TL * 0.55];
    const bend = (-0.25 - 0.35 * tuck) * (1 - q.thumb), cb = Math.cos(bend), sb = Math.sin(bend);
    const T = [M[0] + (tx * cb - ty * sb) * TL * 0.45, M[1] + (tx * sb + ty * cb) * TL * 0.45];
    thO.setAttribute("d", `M${B0[0]} ${f2(B0[1])} L${f2(M[0])} ${f2(M[1])} L${f2(T[0])} ${f2(T[1])}`);
    thO2.setAttribute("d", `M${f2(M[0])} ${f2(M[1])} L${f2(T[0])} ${f2(T[1])}`);
    thS.setAttribute("d", `M${B0[0]} ${f2(B0[1])} L${f2(M[0])} ${f2(M[1])} L${f2(T[0])} ${f2(T[1])}`);
  }

  function render(p) {
    const key = p.toFixed(4) + gesture + gT.toFixed(3) + gust.toFixed(3) + gx.toFixed(3) + gy.toFixed(3);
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
    // he looks toward the cursor, less so while he is busy thinking or glancing away
    const gw = 1 - Math.max(think, look), lgx = gx * gw, lgy = gy * gw;
    const hX = 800 + turn * 10 + lgx * 5, hY = 360 + gust * 6 + lgy * 3;
    const hTilt = tilt + lgx * 2.4;
    head.setAttribute("transform", `translate(${hX.toFixed(2)} ${hY.toFixed(2)}) rotate(${hTilt.toFixed(2)})`);
    feat.setAttribute("transform", `translate(${(turn * 46 + lgx * 8).toFixed(2)} ${(lgy * 4).toFixed(2)}) scale(${(1 - Math.abs(turn) * 0.12).toFixed(3)} 1)`);
    hair.setAttribute("transform", `translate(${(turn * 14 + lgx * 3).toFixed(2)} 0)`);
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
    let gSmile = 0;
    if (gesture) {
      const gu = seg(gT, 0, 0.25) - seg(gT, 0.75, 1);
      let g;
      if (gesture === 1) g = POSE.glasses;
      else if (gesture === 2) g = mix(POSE.comb0, POSE.comb1, seg(gT, 0.25, 0.7));
      else if (gesture === 3) {
        g = { ...POSE.wave };
        g.a += 24 * Math.sin(gT * Math.PI * 2 * 4.5) * (seg(gT, 0.22, 0.32) - seg(gT, 0.68, 0.78));
      } else g = POSE.thumb;
      if (gesture >= 3) gSmile = gu;
      // swing out to the side on the way up/down so the hand never crosses the shoulder
      pose = gu < 0.5 ? mix(pose, POSE.side, gu * 2) : mix(POSE.side, g, (gu - 0.5) * 2);
      if (gesture === 1) nudge = Math.max(nudge, seg(gT, 0.3, 0.42) - seg(gT, 0.42, 0.6));
      else push = Math.max(push, seg(gT, 0.3, 0.6) - seg(gT, 0.75, 1));
    }
    // the whole upper body leans into each gesture
    torso.setAttribute("transform", `rotate(${(pose.lean + gust * 1.5).toFixed(2)} 800 1080)`);
    drawArm(pose, hX, hY, hTilt);
    glasses.setAttribute("transform", `translate(0 ${(-7 * nudge).toFixed(2)})`);
    // locks lift with the comb and blow back harder the faster you scroll
    const blow = push + gust;
    if (locks) locks.setAttribute("transform", `translate(${(blow * 12).toFixed(2)} ${(-blow * 12).toFixed(2)}) rotate(${(blow * 6).toFixed(2)} 0 -120)`);

    // ---- face ----
    const wink = seg(p, 0.8, 0.815) - seg(p, 0.845, 0.86);
    const lx = -7 * think + 8 * look + lgx * 7, ly = -6 * think + lgy * 5;
    eyeL.setAttribute("transform", `translate(${lx.toFixed(2)} ${ly.toFixed(2)}) translate(-42 8) scale(1 ${(1 - wink * 0.9).toFixed(3)}) translate(42 -8)`);
    eyeR.setAttribute("transform", `translate(${lx.toFixed(2)} ${ly.toFixed(2)})`);
    const smile = Math.max(waveW * 0.7, thumbW, pointW, seg(p, 0.88, 0.92), gSmile);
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
  const blink = () => { eyes.classList.add("blink"); setTimeout(() => eyes.classList.remove("blink"), 130); };
  function blinkLoop() {
    setTimeout(() => {
      if (!document.hidden && !document.documentElement.classList.contains("toon-off")) {
        blink();
        const r = Math.random();
        if (r < 0.22) setTimeout(blink, 260);                       // a quick double blink
        else if (r < 0.4) {                                         // or a little eyebrow raise
          brows.classList.add("raise");
          setTimeout(() => brows.classList.remove("raise"), 750);
        }
      }
      blinkLoop();
    }, 3000 + Math.random() * 3200);
  }

  // play one gesture on top of the current scroll pose
  const GDUR = { 1: 1600, 2: 2000, 3: 2400, 4: 1900 };
  function playGesture(id) {
    if (gesture) return false;
    gesture = id;
    const dur = GDUR[id], t0 = performance.now();
    const step = (now) => {
      gT = clamp((now - t0) / dur);
      lastKey = ""; render(current);
      if (gT < 1) requestAnimationFrame(step);
      else { gesture = 0; gT = 0; lastKey = ""; render(current); }
    };
    requestAnimationFrame(step);
    return true;
  }

  // every so often, while resting near the top, he does something: glasses, wave, hair, thumbs-up
  const IDLE = [1, 3, 2, 4];
  let idleI = 0;
  function gestureLoop() {
    setTimeout(() => {
      if (!document.hidden && current < 0.06 && playGesture(IDLE[idleI])) idleI = (idleI + 1) % IDLE.length;
      gestureLoop();
    }, 6000 + Math.random() * 3500);
  }

  // click or tap an empty part of the hero and he reacts
  const REACT = [3, 4, 1, 2];
  let reactI = 0;
  function bindReactions() {
    const hero = $("hero");
    if (!hero) return;
    hero.addEventListener("click", (e) => {
      if (e.target.closest("a, button, input, textarea, label, [data-detail], [role='button']")) return;
      if (current > 0.06) return;
      if (playGesture(REACT[reactI])) reactI = (reactI + 1) % REACT.length;
    });
  }

  // eyes and head follow the mouse (mouse only, and only while the hero is on screen)
  let gazeRaf = null, gazeTs = 0, gazeIdle = null, headPt = null;
  function gazeTick(ts) {
    const dt = gazeTs ? Math.min(0.05, (ts - gazeTs) / 1000) : 0.016;
    gazeTs = ts;
    const k = 1 - Math.exp(-7 * dt);
    gx += (tgx - gx) * k; gy += (tgy - gy) * k;
    if (Math.abs(tgx - gx) < 0.002 && Math.abs(tgy - gy) < 0.002) { gx = tgx; gy = tgy; }
    render(current);
    if (gx !== tgx || gy !== tgy) gazeRaf = requestAnimationFrame(gazeTick);
    else { gazeRaf = null; gazeTs = 0; }
  }
  function aimGaze(x, y) {
    tgx = x; tgy = y;
    if (gazeRaf === null) gazeRaf = requestAnimationFrame(gazeTick);
  }
  function bindGaze() {
    const measure = () => { const r = head.getBoundingClientRect(); headPt = [r.left + r.width / 2, r.top + r.height * 0.45]; };
    window.addEventListener("resize", () => { headPt = null; }, { passive: true });
    window.addEventListener("scroll", () => { headPt = null; }, { passive: true });
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || document.documentElement.classList.contains("toon-off")) return;
      if (!headPt) measure();
      aimGaze(clamp((e.clientX - headPt[0]) / (window.innerWidth * 0.45), -1, 1),
              clamp((e.clientY - headPt[1]) / (window.innerHeight * 0.5), -1, 1));
      clearTimeout(gazeIdle);
      gazeIdle = setTimeout(() => aimGaze(0, 0), 4500);   // look back at the viewer when the mouse rests
    }, { passive: true });
    document.addEventListener("pointerleave", () => aimGaze(0, 0));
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
  // gentle life stays on even with Reduce Motion: blinks, eyes following the mouse,
  // and reactions the visitor asks for by clicking. Big unprompted movement does not.
  blinkLoop();
  bindGaze();
  bindReactions();
  if (!reduceMotion) {
    gestureLoop();
    // say hello with a wave shortly after the page opens at the top
    if (current < 0.06) setTimeout(() => playGesture(3), 900);
    const title = document.querySelector(".hero-title");
    if (title) scramble(title);
  }
})();
