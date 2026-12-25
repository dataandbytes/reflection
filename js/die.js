// die.js — roll for the day's question. app.js loads this only when dice mode
// is on.
//
// There are twelve categories and a dodecahedron has twelve faces, so each
// face is a category. The question is picked first, by the same no-repeat
// rule as always; the die then takes a physically honest roll that happens to
// end on its category. Everything is drawn on a plain 2D canvas.

(function () {
  "use strict";

  // ── The solid ───────────────────────────────────────────────────────
  const P = (1 + Math.sqrt(5)) / 2, I = 1 / P;
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
  const S = [-1, 1], V = [];
  for (const a of S) for (const b of S) {
    for (const c of S) V.push([a, b, c]);
    V.push([0, a*I, b*P], [a*I, b*P, 0], [a*P, 0, b*I]);
  }
  const F = [];
  for (const a of S) for (const b of S) for (const n of [[a, 0, b*P], [a*P, b, 0], [0, a*P, b]]) {
    const N = norm(n), top = Math.max(...V.map((v) => dot(v, N)));
    const ids = V.map((_, i) => i).filter((i) => dot(V[i], N) > top - 1e-6);
    const c = N.map((v) => v * top);
    const u = norm(V[ids[0]].map((v, k) => v - c[k])), r = cross(u, N);
    const ang = (i) => { const d = V[i].map((v, k) => v - c[k]); return Math.atan2(dot(d, u), dot(d, r)); };
    F.push({ n: N, c, u, r, ids: ids.sort((x, y) => ang(x) - ang(y)) });
  }
  // Rotation that puts face f flat on top, reading upright.
  const upright = (f) => [F[f].r, F[f].u, F[f].n];
  const mul = (A, B) => A.map((row) => [0,1,2].map((j) => row[0]*B[0][j] + row[1]*B[1][j] + row[2]*B[2][j]));
  const app = (A, v) => [dot(A[0], v), dot(A[1], v), dot(A[2], v)];
  const Rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[1,0,0],[0,c,-s],[0,s,c]]; };
  const Rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c,-s,0],[s,c,0],[0,0,1]]; };

  // ── The roll ────────────────────────────────────────────────────────
  // How high the centre sits when tumbled by angle a: the lowest corner is
  // what touches the table. That is also the die's potential energy.
  const TAU = Math.PI * 2, N = 1440, H = [];
  { const V0 = V.map((v) => app(upright(0), v));
    for (let i = 0; i < N; i++) { const R = Rx(i / N * TAU); H.push(-Math.min(...V0.map((v) => app(R, v)[2]))); } }
  const wrap = (i) => ((i % N) + N) % N;
  const height = (a) => { const x = a / TAU * N, i = Math.floor(x), f = x - i; return H[wrap(i)] * (1-f) + H[wrap(i+1)] * f; };
  const slope = (a) => { const i = Math.floor(a / TAU * N); return (H[wrap(i+1)] - H[wrap(i)]) / (TAU / N); };

  const DT = 1/240, HOPS = [[.44, 0], [.30, 1.15], [.17, .35]], HOLD = 3;
  function hop(t) {
    for (let k = 0; k < HOPS.length; k++) {
      const [d, h] = HOPS[k];
      if (t < d) { const p = t / d; return k ? 4*h*p*(1-p) : HOLD*(1-p*p) + 5*p*(1-p); }
      t -= d;
    }
    return 0;
  }

  function simulate(a0, w0) {
    const A = [], hits = []; let a = a0, w = w0, t = 0, crest = 99, lastHop = 0;
    while (t < 4) {
      A.push(a);
      const air = hop(t) > 0;
      if (!air) w += (-24 * slope(a) - .4 * w) * DT;
      const s0 = slope(a) * Math.sign(w), next = a + w * DT, s1 = slope(next) * Math.sign(w);
      if (!air && s0 > 0 && s1 < 0) crest = Math.abs(w);         // just went over an edge
      a = next; t += DT;
      let k = 0, acc = 0; while (k < HOPS.length && t >= acc + HOPS[k][0]) acc += HOPS[k++][0];
      if (k > lastHop) { hits.push([t, 1 - k * .2]); lastHop = k; w *= .84; }
      if (!air && s0 < 0 && s1 > 0) {                             // a face slaps down
        hits.push([t, Math.min(1, Math.abs(w) / 14)]);
        w *= Math.abs(w) > 5.2 ? .84 : .5;
        if (Math.abs(w) < .45) { A.push(a); return { A, hits, end: a, T: t, crest }; }
      }
    }
    return null;
  }

  // The question is already chosen, so search for an honest roll that ends on
  // its face. Prefer the one that almost doesn't make it over the last edge.
  function planRoll() {
    let best = null;
    for (let i = 0; i < 400 || (!best && i < 8000); i++) {
      const a0 = Math.random() * TAU;
      if (Math.cos(a0) > -.1) continue;                 // don't show the answer in the hand
      const r = simulate(a0, -(13 + Math.random() * 5));
      if (!r) continue;
      const off = Math.abs(r.end / TAU - Math.round(r.end / TAU)) * TAU;
      if (off > .03 || r.T < 1.6 || r.T > 3.2) continue;
      if (!best || r.crest < best.crest) best = r;
    }
    if (!best) return null;
    const n = best.A.length, yaw0 = (Math.random() < .5 ? -1 : 1) * (1.5 + Math.random());
    best.end = Math.round(best.end / TAU) * TAU;
    best.yaw = best.A.map((_, i) => yaw0 * (1 - i / (n - 1)) ** 2);
    let x = 0, y = 0; best.path = [[0, 0]];
    for (let i = 1; i < n; i++) {
      const step = Math.abs(best.A[i] - best.A[i-1]);
      x += -Math.sin(best.yaw[i]) * step; y += Math.cos(best.yaw[i]) * step;
      best.path.push([x, y]);
    }
    return best;
  }

  // ── What the faces say ──────────────────────────────────────────────
  // Twelve faces, however many categories questions.js has: extra ones wait
  // their turn, missing ones repeat, and today's is always on the die.
  function dealFaces(categories, today) {
    const names = categories.filter((c, i) => c && categories.indexOf(c) === i);
    const at = Math.max(0, names.indexOf(today)) % 12;
    const faces = F.map((_, i) => names[i % names.length] || "");
    faces[at] = today || "";
    return { faces, at };
  }
  function wrapLabel(text) {
    const lines = [];
    for (const word of text.replace(/ & /g, " &\u00a0").split(" ")) {
      const last = lines[lines.length - 1];
      if (last && word[0] !== "&" && (last + " " + word).length <= 12) lines[lines.length - 1] = last + " " + word;
      else lines.push(word);
    }
    return lines;
  }

  // ── On screen ───────────────────────────────────────────────────────
  const BONE = [246, 244, 238], SHADE = [30, 25, 21], INK = "#0b0a09", CAM = 15;
  const LIGHT = norm([-.45, .6, .75]);
  const PAUSE = .42, DIVE = 1;                 // seconds: rest, then open the face
  const ease = (p) => p < .5 ? 8 * p ** 4 : 1 - (-2 * p + 2) ** 4 / 2;
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (c) => "rgb(" + c.join() + ")";
  let current = null;                          // closes whichever table is open

  // heading: the element already holding today's question
  // category: its category · categories: every category, for the other faces
  function open({ heading, category, categories, onDone }) {
    if (current) {                             // e.g. left open overnight
      const covered = document.body.classList.contains("table");
      current();
      document.body.classList.toggle("table", covered);
    }
    const roll = planRoll();
    if (!roll) { document.body.classList.remove("table"); onDone(); return; }

    const { faces: names, at: face } = dealFaces(categories, category);
    const labels = names.map(wrapLabel);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const table = document.createElement("div");
    table.className = "dice-table";
    table.innerHTML =
      '<canvas tabindex="0" role="button" aria-label="Roll the die for today\'s question"></canvas>' +
      '<div class="dice-cue" aria-hidden="true"><b>What will today ask?</b><span>Flick the die, or tap it</span></div>';
    const cv = table.firstChild, cue = table.lastChild, g = cv.getContext("2d");
    document.body.appendChild(table);

    // The phone's status bar should match the dark table while it's up.
    const bars = [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => [m, m.content]);
    bars.forEach(([m]) => { m.content = "#0a0908"; });

    let W, Ht, U, D, page, mode = "idle", t0 = 0, rate = 1, felt = 0, raf = 0, down = null;

    function size() {
      D = Math.min(window.devicePixelRatio || 1, 2);
      W = table.clientWidth; Ht = table.clientHeight;
      cv.width = W * D; cv.height = Ht * D;
      U = Math.min(W * .27, Ht * .19, 150) / 1.73;   // pixels per unit at table height
      const hex = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim();
      page = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      if (mode === "idle" && still) draw(pose(0));
    }

    // x, y: place on the table · z: height of the centre · R: orientation
    function draw({ x, y, z, R, zoom = 1, reveal = 0 }) {
      g.setTransform(D, 0, 0, D, 0, 0);
      const cx = W / 2, cy = Ht / 2;
      const pool = g.createRadialGradient(cx, cy * .9, 0, cx, cy, Math.max(W, Ht) * .75);
      pool.addColorStop(0, "#2b2723"); pool.addColorStop(.55, "#161412"); pool.addColorStop(1, "#0a0908");
      g.fillStyle = pool; g.fillRect(0, 0, W, Ht);

      const proj = (p) => { const k = U * zoom * CAM / (CAM - p[2]); return [cx + p[0] * k, cy - p[1] * k]; };
      const pts = V.map((v) => { const q = app(R, v); return [q[0] + x, q[1] + y, q[2] + z]; });
      const trace = (poly, dx) => { g.beginPath(); poly.forEach((p, i) => g[i ? "lineTo" : "moveTo"](p[0] + dx, p[1])); g.closePath(); };

      // Shadow: every corner thrown onto the table, then the outline of those,
      // softer the higher the die is. Once the camera dives it's out of frame.
      if (zoom < 3) {
        const sh = pts.map((p) => proj([p[0] + p[2] * .32, p[1] - p[2] * .42, 0])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const lift = Math.max(0, z - 1.4);
        g.save();
        g.shadowColor = "rgba(0,0,0," + .85 / (1 + lift * .35) + ")";
        g.shadowBlur = (12 + lift * 16) * D;
        g.shadowOffsetX = 9999 * D;                  // draw only the blur, not the shape
        trace(half(sh).concat(half(sh.reverse())), -9999);
        g.fill(); g.restore();
      }

      const seen = F.map((f, i) => {
        const n = app(R, f.n), c = app(R, f.c), C = [c[0] + x, c[1] + y, c[2] + z];
        return { i, f, n, C, facing: dot(n, [-C[0], -C[1], CAM - C[2]]) };
      }).filter((s) => s.facing > 0).sort((a, b) => a.C[2] - b.C[2]);

      for (const { i, f, n, C } of seen) {
        const winner = i === face, lit = Math.min(1, .3 + .72 * Math.max(0, dot(n, LIGHT)) + .1 * n[2]);
        const colour = rgb(mix(mix(SHADE, BONE, lit), page, winner ? Math.min(1, reveal * 2.2) : 0));
        trace(f.ids.map((k) => proj(pts[k])), 0);
        g.fillStyle = colour; g.lineJoin = "round"; g.lineWidth = 1.1;
        g.strokeStyle = winner && reveal ? colour : "rgba(255,253,246," + (.25 + .5 * lit) + ")";
        g.fill(); g.stroke();

        const alpha = (1 - Math.min(1, reveal * 2.6)) * Math.min(1, Math.max(0, (n[2] - .12) * 2.2));
        if (alpha <= 0) continue;
        // Lay the letters in the plane of the face.
        const o = proj(C), e = .01, r = app(R, f.r), u = app(R, f.u);
        const X = proj(C.map((v, k) => v + r[k] * e)), Y = proj(C.map((v, k) => v - u[k] * e)), lines = labels[i];
        g.save();
        g.transform((X[0] - o[0]) / e / 100, (X[1] - o[1]) / e / 100, (Y[0] - o[0]) / e / 100, (Y[1] - o[1]) / e / 100, o[0], o[1]);
        g.globalAlpha = alpha; g.fillStyle = INK; g.textAlign = "center"; g.textBaseline = "middle";
        g.font = "650 25px Inter, -apple-system, sans-serif";
        if ("letterSpacing" in g) g.letterSpacing = "-0.6px";
        const fit = Math.min(1, 150 / Math.max(...lines.map((l) => g.measureText(l).width)), 95 / (lines.length * 28));
        g.scale(fit, fit);
        lines.forEach((l, k) => g.fillText(l, 0, (k - (lines.length - 1) / 2) * 28));
        g.restore();
      }
    }

    // The die, t seconds into the roll.
    function pose(t) {
      const n = roll.A.length - 1, i = Math.min(n, Math.max(0, t / DT)), k = Math.floor(i), f = i - k, k1 = Math.min(n, k + 1);
      const at = (a) => a[k] * (1 - f) + a[k1] * f;
      const angle = i >= n ? roll.end : at(roll.A), s = roll.path[0], e = roll.path[n];
      const px = roll.path[k][0] * (1 - f) + roll.path[k1][0] * f - e[0], py = roll.path[k][1] * (1 - f) + roll.path[k1][1] * f - e[1];
      // Turn and scale the path so it runs from the hand to the centre.
      const sx = s[0] - e[0], sy = s[1] - e[1], m = sx * sx + sy * sy, hold = -Math.min(Ht * .13, 130) / U;
      const c = hold * sy / m, d = hold * sx / m;
      return { x: px * c - py * d, y: px * d + py * c, z: height(angle) + hop(t), R: mul(Rz(at(roll.yaw)), mul(Rx(angle), upright(face))) };
    }

    function frame(now) {
      if (mode === "idle") {
        const s = now / 1000, p = pose(0);
        p.z += .16 * Math.sin(s * 1.5);
        p.R = mul(Rz(.16 * Math.sin(s * .7)), mul(Rx(.14 * Math.sin(s * .9)), p.R));
        draw(p);
      } else {
        const t = Math.max(0, now - t0) / 1000 * rate;
        for (; felt < roll.hits.length && roll.hits[felt][0] <= t; felt++) {
          if (navigator.vibrate) navigator.vibrate(Math.round(4 + 14 * roll.hits[felt][1]));
        }
        const p = Math.min(1, (t - roll.T - PAUSE) / DIVE);
        if (p >= 1) return finish();
        const s = pose(t);
        if (p > 0) { s.zoom = 1 + (Math.hypot(W, Ht) / 2 / U - 1) * ease(p); s.reveal = p; }
        draw(s);
      }
      raf = requestAnimationFrame(frame);
    }

    function close() {
      current = null;
      cancelAnimationFrame(raf);
      removeEventListener("resize", size);
      removeEventListener("pointerup", release);
      bars.forEach(([m, colour]) => { m.content = colour; });
      document.body.classList.remove("table");
      table.remove();
    }
    function finish() {
      close();
      if (!still) ink(heading);
      heading.focus({ preventScroll: true });        // so it's read aloud
      onDone();
    }
    function press(speed) {
      if (still || mode === "roll") return finish();   // a second tap skips ahead
      mode = "roll"; t0 = performance.now(); rate = 1 + Math.min(.18, speed * .06);
      cue.classList.add("gone");
    }
    function release(e) {
      if (!down) return;
      const speed = Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) / Math.max(16, e.timeStamp - down.timeStamp);
      down = null; press(speed);
    }

    cv.addEventListener("pointerdown", (e) => { if (e.isPrimary && !e.button) down = e; });
    addEventListener("pointerup", release);
    cv.addEventListener("click", (e) => { if (!e.detail) press(1); });   // screen readers
    cv.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); press(1); }
      if (e.key === "Escape") finish();
    });
    addEventListener("resize", size);
    // Hide the page underneath only once the table has faded in over it.
    table.addEventListener("animationend", (e) => { if (e.target === table) document.body.classList.add("table"); });
    if (still) document.body.classList.add("table");

    current = close;
    size();
    cv.focus({ preventScroll: true });
    if (still) document.fonts.load("650 25px Inter").then(() => { if (current === close) size(); }, () => {});
    else raf = requestAnimationFrame(frame);
  }

  // Upper or lower outline of points sorted left to right.
  function half(points) {
    const out = [];
    for (const p of points) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  }

  // The question soaks into the page a word at a time, then goes back to
  // being plain text.
  function ink(heading) {
    const text = heading.textContent;
    heading.textContent = "";
    text.split(" ").forEach((word, i) => {
      const s = document.createElement("span");
      s.className = "ink"; s.style.animationDelay = i * 42 + "ms"; s.textContent = word;
      heading.append(...(i ? [" ", s] : [s]));
    });
    const last = heading.lastChild;
    last.addEventListener("animationend", () => { if (last.parentNode === heading) heading.textContent = text; });
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { F, V, app, mul, Rx, Rz, upright, planRoll, dealFaces, wrapLabel };   // for tests
  } else {
    window.ReflectionDie = { open };
  }
})();
