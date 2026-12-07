// Camom Magic · motor de contornos de precisão (próprio).
// 1) Para cada cor, faz uma "máscara" e alisa de leve (tira o degrau dos pixels sem mudar o desenho).
// 2) Acha o contorno exato no meio da borda, com precisão abaixo de 1 pixel (marching squares).
// 3) Descobre os cantos de verdade (bico da estrela, quina da letra) e mantém eles pontudos.
// 4) Entre os cantos, ajusta curvas de Bézier cúbicas (as mesmas do Corel/Illustrator) com erro controlado.
// Modo "empilhado": cada cor fica por baixo das cores de cima, então não sobra fresta entre elas.
(function (G) {
  'use strict';

  // Desfoque gaussiano aproximado (3 passadas de caixa) num campo float
  function boxBlur(src, w, h, r) {
    if (r < 1) return src;
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h), k = 1 / (2 * r + 1);
    for (let y = 0; y < h; y++) {
      const o = y * w; let acc = 0;
      for (let x = -r; x <= r; x++) acc += src[o + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) { tmp[o + x] = acc * k; acc += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) { out[y * w + x] = acc * k; acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
    }
    return out;
  }
  function gauss(f, w, h, sigma) {
    if (sigma < 0.3) return f;
    const r = Math.max(1, Math.round(Math.sqrt(12 * sigma * sigma / 3 + 1) / 2 - 0.5));
    return boxBlur(boxBlur(boxBlur(f, w, h, r), w, h, r), w, h, r);
  }

  // Marching squares: devolve contornos fechados (listas de pontos) da linha f = 0.5
  function contours(f, w, h) {
    // campo com borda de 1 pixel em zero (garante contornos fechados)
    const W = w + 2, H = h + 2, F = new Float32Array(W * H);
    for (let y = 0; y < h; y++) F.set(f.subarray(y * w, y * w + w), (y + 1) * W + 1);
    const iso = 0.5;
    // id das arestas: horizontais (x,y)->(x+1,y): y*W+x ; verticais (x,y)->(x,y+1): W*H + y*W+x
    const VOFF = W * H, pt = new Map(), adj = new Map();
    const point = id => {
      let p = pt.get(id); if (p) return p;
      let x, y;
      if (id < VOFF) { const yy = Math.floor(id / W), xx = id - yy * W, a = F[id], b = F[id + 1]; x = xx + (iso - a) / (b - a); y = yy; }
      else { const j = id - VOFF, yy = Math.floor(j / W), xx = j - yy * W, a = F[j], b = F[j + W]; x = xx; y = yy + (iso - a) / (b - a); }
      p = [x - 1, y - 1]; pt.set(id, p); return p;
    };
    const link = (a, b) => { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); };
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
      const i = y * W + x, tl = F[i] > iso, tr = F[i + 1] > iso, br = F[i + W + 1] > iso, bl = F[i + W] > iso;
      const c = (tl << 3) | (tr << 2) | (br << 1) | bl; if (c === 0 || c === 15) continue;
      const T = i, B = i + W, L = VOFF + i, R = VOFF + i + 1;
      switch (c) {
        case 1: case 14: link(L, B); break;
        case 2: case 13: link(B, R); break;
        case 3: case 12: link(L, R); break;
        case 4: case 11: link(T, R); break;
        case 6: case 9: link(T, B); break;
        case 7: case 8: link(L, T); break;
        case 5: case 10: { // sela: decide pelo centro
          const ctr = (F[i] + F[i + 1] + F[i + W] + F[i + W + 1]) / 4 > iso;
          if ((c === 5) === ctr) { link(L, T); link(B, R); } else { link(T, R); link(L, B); }
          break;
        }
      }
    }
    const out = [], done = new Set();
    for (const start of adj.keys()) {
      if (done.has(start)) continue;
      const loop = []; let prev = -1, cur = start;
      while (cur !== undefined && !done.has(cur)) {
        done.add(cur); loop.push(point(cur));
        const n = adj.get(cur); const nx = n[0] !== prev ? n[0] : n[1]; prev = cur; cur = nx;
      }
      if (loop.length >= 6) out.push(loop);
    }
    return out;
  }

  const area = p => { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const q = p[i], r = p[(i + 1) % n]; a += q[0] * r[1] - r[0] * q[1]; } return a / 2; };

  // Reamostra o contorno com pontos a cada ~step px (deixa o ajuste das curvas estável)
  function resample(p, step) {
    const out = [p[0]]; let acc = 0;
    for (let i = 1; i <= p.length; i++) {
      const a = p[i - 1], b = p[i % p.length]; let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), s = 0;
      while (acc + (d - s) >= step) { s += step - acc; acc = 0; out.push([a[0] + dx * s / d, a[1] + dy * s / d]); }
      acc += d - s;
    }
    if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < step * 0.5) out.pop();
    return out;
  }

  // Cantos: ângulo entre a direção de chegada e a de saída, olhando k pontos para trás e para frente
  function findCorners(p, k, minTurnDeg) {
    const n = p.length, turn = new Float32Array(n), lim = minTurnDeg * Math.PI / 180;
    for (let i = 0; i < n; i++) {
      const a = p[(i - k + n) % n], b = p[i], c = p[(i + k) % n];
      const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      let d = Math.abs(a2 - a1); if (d > Math.PI) d = 2 * Math.PI - d; turn[i] = d;
    }
    const cs = [];
    for (let i = 0; i < n; i++) {
      if (turn[i] < lim) continue;
      let peak = true; for (let j = 1; j <= k; j++) if (turn[(i + j) % n] > turn[i] || turn[(i - j + n) % n] > turn[i]) { peak = false; break; }
      // num círculo pequeno a curva é igual em todo lugar: só é canto se dobrar bem mais que a vizinhança
      const around = (turn[(i + 2 * k) % n] + turn[(i - 2 * k + n) % n] + turn[(i + 3 * k) % n] + turn[(i - 3 * k + 3 * n) % n]) / 4;
      if (turn[i] < around * 2.2 + 0.18) peak = false;
      if (peak && (!cs.length || i - cs[cs.length - 1] > k)) cs.push(i);
    }
    if (cs.length > 1 && cs[0] + n - cs[cs.length - 1] <= k) cs.pop();
    return cs;
  }

  // ---- Ajuste de curvas de Bézier (método de Schneider, "Graphics Gems") ----
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, s) => [a[0] * s, a[1] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const norm = a => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
  const bez = (c, t) => { const u = 1 - t; return [u * u * u * c[0][0] + 3 * u * u * t * c[1][0] + 3 * u * t * t * c[2][0] + t * t * t * c[3][0], u * u * u * c[0][1] + 3 * u * u * t * c[1][1] + 3 * u * t * t * c[2][1] + t * t * t * c[3][1]]; };
  const bezD = (c, t) => { const u = 1 - t; return [3 * (u * u * (c[1][0] - c[0][0]) + 2 * u * t * (c[2][0] - c[1][0]) + t * t * (c[3][0] - c[2][0])), 3 * (u * u * (c[1][1] - c[0][1]) + 2 * u * t * (c[2][1] - c[1][1]) + t * t * (c[3][1] - c[2][1]))]; };
  const bezDD = (c, t) => { const u = 1 - t; return [6 * (u * (c[2][0] - 2 * c[1][0] + c[0][0]) + t * (c[3][0] - 2 * c[2][0] + c[1][0])), 6 * (u * (c[2][1] - 2 * c[1][1] + c[0][1]) + t * (c[3][1] - 2 * c[2][1] + c[1][1]))]; };
  function chordParams(pts) { const u = [0]; for (let i = 1; i < pts.length; i++) u.push(u[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const L = u[u.length - 1] || 1; return u.map(v => v / L); }
  function genBez(pts, u, t1, t2) {
    const p0 = pts[0], p3 = pts[pts.length - 1]; let C00 = 0, C01 = 0, C11 = 0, X0 = 0, X1 = 0;
    for (let i = 0; i < pts.length; i++) {
      const t = u[i], s = 1 - t, b1 = 3 * t * s * s, b2 = 3 * t * t * s, A1 = mul(t1, b1), A2 = mul(t2, b2);
      C00 += dot(A1, A1); C01 += dot(A1, A2); C11 += dot(A2, A2);
      const tmp = sub(pts[i], add(mul(p0, s * s * s + b1), mul(p3, b2 + t * t * t)));
      X0 += dot(A1, tmp); X1 += dot(A2, tmp);
    }
    const det = C00 * C11 - C01 * C01, seg = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
    let a1 = det ? (X0 * C11 - X1 * C01) / det : 0, a2 = det ? (C00 * X1 - C01 * X0) / det : 0;
    if (!(a1 > seg * 1e-3) || !(a2 > seg * 1e-3) || a1 > seg * 2 || a2 > seg * 2) { a1 = a2 = seg / 3; }
    return [p0, add(p0, mul(t1, a1)), add(p3, mul(t2, a2)), p3];
  }
  function maxErr(pts, c, u) { let m = 0, at = Math.floor(pts.length / 2); for (let i = 1; i < pts.length - 1; i++) { const q = bez(c, u[i]), d = (q[0] - pts[i][0]) ** 2 + (q[1] - pts[i][1]) ** 2; if (d > m) { m = d; at = i; } } return [m, at]; }
  function reparam(pts, c, u) { return u.map((t, i) => { const q = sub(bez(c, t), pts[i]), d1 = bezD(c, t), d2 = bezDD(c, t), den = dot(d1, d1) + dot(q, d2); if (!den) return t; const nt = t - dot(q, d1) / den; return nt < 0 ? 0 : nt > 1 ? 1 : nt; }); }
  function fitCubic(pts, t1, t2, err2, out, depth) {
    if (pts.length === 2) { const d = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) / 3; out.push([add(pts[0], mul(t1, d)), add(pts[1], mul(t2, d)), pts[1]]); return; }
    let u = chordParams(pts), c = genBez(pts, u, t1, t2), [e, at] = maxErr(pts, c, u);
    if (e < err2) { out.push([c[1], c[2], c[3]]); return; }
    if (e < err2 * 9) { for (let k = 0; k < 6; k++) { u = reparam(pts, c, u); c = genBez(pts, u, t1, t2); [e, at] = maxErr(pts, c, u); if (e < err2) { out.push([c[1], c[2], c[3]]); return; } } }
    if (depth > 18 || pts.length < 4) { out.push([c[1], c[2], c[3]]); return; }
    at = Math.max(1, Math.min(pts.length - 2, at));
    const tc = norm(sub(pts[at - 1], pts[at + 1]));
    fitCubic(pts.slice(0, at + 1), t1, tc, err2, out, depth + 1);
    fitCubic(pts.slice(at), mul(tc, -1), t2, err2, out, depth + 1);
  }
  // tangente estimada com alguns pontos (mais estável que só o vizinho)
  const tanStart = (pts, k) => { const n = Math.min(pts.length - 1, k); return norm(sub(pts[n], pts[0])); };
  const tanEnd = (pts, k) => { const n = Math.max(0, pts.length - 1 - k); return norm(sub(pts[n], pts[pts.length - 1])); };

  // Contorno fechado → curvas. Retas viram linha reta de verdade.
  // Deixa o canto pontudo de novo: cruza as retas dos dois lados (o alisamento tinha arredondado a ponta)
  function sharpen(p, cs, k) {
    const n = p.length, fitDir = (from, to) => { const a = p[(from + n) % n], b = p[(to + n) % n]; return [a, norm(sub(b, a))]; };
    // o lado é reto? (só aí faz sentido esticar até a ponta)
    const straight = (from, to) => { const a = p[(from + n) % n], b = p[(to + n) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let m = 0; for (let j = from; j !== to; j += from < to ? 1 : -1) { const q = p[(j + n) % n]; m = Math.max(m, Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L); } return m < Math.max(0.6, L * 0.035); };
    for (const c of cs) {
      if (!straight(c - 3 * k, c - k) || !straight(c + k, c + 3 * k)) continue;
      const [a1, d1] = fitDir(c - 3 * k, c - k), [a2, d2] = fitDir(c + 3 * k, c + k);
      const den = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(den) < 0.2) continue;
      const t = ((a2[0] - a1[0]) * d2[1] - (a2[1] - a1[1]) * d2[0]) / den, X = [a1[0] + d1[0] * t, a1[1] + d1[1] * t];
      if (Math.hypot(X[0] - p[c][0], X[1] - p[c][1]) > k * 1.2) continue;
      for (let j = 1; j < k; j++) { // os pontos da curvinha do canto passam a seguir as retas
        const f = j / k, b = p[(c - k + n) % n], q = p[(c + k) % n];
        p[(c - k + j + n) % n] = [b[0] + (X[0] - b[0]) * f, b[1] + (X[1] - b[1]) * f];
        p[(c + k - j) % n] = [q[0] + (X[0] - q[0]) * f, q[1] + (X[1] - q[1]) * f];
      }
      p[c] = X;
    }
  }

  function fitLoop(p, o) {
    const n = p.length, cs = findCorners(p, o.cornerK, o.cornerDeg);
    if (cs.length) sharpen(p, cs, Math.max(2, Math.round(o.cornerK * 0.8)));
    let parts;
    if (cs.length) {
      parts = cs.map((c, i) => { const e = cs[(i + 1) % cs.length], seg = []; for (let j = c; ; j = (j + 1) % n) { seg.push(p[j]); if (j === e && seg.length > 1) break; if (seg.length > n + 1) break; } return seg; });
    } else { // sem cantos (círculo, gota): divide em 2 metades e emenda liso
      const h = Math.floor(n / 2); parts = [p.slice(0, h + 1), p.slice(h).concat([p[0]])];
    }
    const segs = [];
    parts.forEach((pts, i) => {
      if (pts.length < 2) return;
      // é praticamente reto? então é uma reta
      const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let dev = 0; if (L > 0) for (const q of pts) dev = Math.max(dev, Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L);
      if (L > 0 && dev < o.lineTol) { segs.push(['L', b]); return; }
      let t1, t2;
      if (cs.length) { t1 = tanStart(pts, o.tanK); t2 = tanEnd(pts, o.tanK); }
      else { // emenda lisa entre as duas metades
        const prev = parts[(i + parts.length - 1) % parts.length], next = parts[(i + 1) % parts.length];
        t1 = norm(sub(pts[Math.min(pts.length - 1, o.tanK)], prev[Math.max(0, prev.length - 1 - o.tanK)]));
        t2 = norm(sub(pts[Math.max(0, pts.length - 1 - o.tanK)], next[Math.min(next.length - 1, o.tanK)]));
      }
      const out = []; fitCubic(pts, t1, t2, o.err * o.err, out, 0);
      for (const c of out) segs.push(['C', c[0], c[1], c[2]]);
    });
    const start = cs.length ? p[cs[0]] : p[0];
    return { start, segs };
  }

  // labels: Int16Array (−1 = transparente), K cores. Devolve camadas empilhadas da maior para a menor.
  function vectorize(lab, w, h, pal, o) {
    const K = pal.length, cnt = new Float64Array(K);
    for (let i = 0; i < lab.length; i++) if (lab[i] >= 0) cnt[lab[i]]++;
    const order = [...Array(K).keys()].filter(k => cnt[k] > 0).sort((a, b) => cnt[b] - cnt[a]);
    const rank = new Int16Array(K).fill(-1); order.forEach((k, r) => { rank[k] = r; });
    const layers = [];
    order.forEach((k, r) => {
      // máscara: esta cor + todas as que ficam por cima (assim esta passa por baixo delas)
      const m = new Float32Array(w * h);
      for (let i = 0; i < lab.length; i++) { const v = lab[i]; if (v >= 0 && rank[v] >= r) m[i] = 1; }
      const f = gauss(m, w, h, o.sigma);
      const loops = contours(f, w, h).filter(lp => Math.abs(area(lp)) >= o.minArea);
      const paths = loops.map(lp => fitLoop(resample(lp, o.step), o));
      if (paths.length) layers.push({ k, color: pal[k], paths });
      if (o.progress) o.progress(r + 1, order.length);
    });
    return layers;
  }

  G.CamomEngine = { vectorize };
})(typeof self !== 'undefined' ? self : window);
