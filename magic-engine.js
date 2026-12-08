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
    const n = p.length, fitDir = (from, to) => { const a = p[((from % n) + n) % n], b = p[((to % n) + n) % n]; return [a, norm(sub(b, a))]; };
    // o lado é reto? (só aí faz sentido esticar até a ponta)
    const straight = (from, to) => { const a = p[((from % n) + n) % n], b = p[((to % n) + n) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let m = 0; for (let j = from; j !== to; j += from < to ? 1 : -1) { const q = p[((j % n) + n) % n]; m = Math.max(m, Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L); } return m < Math.max(0.6, L * 0.035); };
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

  // ===== Refino geométrico: retas perfeitas, arcos de círculo de verdade, cantos exatos, poucos nós =====
  // Reta pelos pontos (mínimos quadrados total): centro, direção e maior desvio
  function lineFit(pts) {
    let mx = 0, my = 0; for (const q of pts) { mx += q[0]; my += q[1]; } mx /= pts.length; my /= pts.length;
    let sxx = 0, syy = 0, sxy = 0; for (const q of pts) { const dx = q[0] - mx, dy = q[1] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), d = [Math.cos(ang), Math.sin(ang)];
    let dev = 0; for (const q of pts) dev = Math.max(dev, Math.abs((q[0] - mx) * d[1] - (q[1] - my) * d[0]));
    return { c: [mx, my], d, dev };
  }
  // Círculo pelos pontos (Kasa): centro, raio, maior desvio
  function circleFit(pts) {
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0, sz = 0; const n = pts.length;
    for (const [x, y] of pts) { const z = x * x + y * y; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; sz += z; }
    // resolve [sxx sxy sx; sxy syy sy; sx sy n] [D E F] = -[sxz syz sz]
    const A = [[sxx, sxy, sx], [sxy, syy, sy], [sx, sy, n]], B = [-sxz, -syz, -sz];
    const det3 = M => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
    const D0 = det3(A); if (Math.abs(D0) < 1e-9) return null;
    const col = k => A.map((r, i) => r.map((v, j) => (j === k ? B[i] : v)));
    const D = det3(col(0)) / D0, E = det3(col(1)) / D0, F = det3(col(2)) / D0;
    const cx = -D / 2, cy = -E / 2, r2 = cx * cx + cy * cy - F; if (!(r2 > 0)) return null;
    const R = Math.sqrt(r2); let dev = 0; for (const [x, y] of pts) dev = Math.max(dev, Math.abs(Math.hypot(x - cx, y - cy) - R));
    return { c: [cx, cy], R, dev };
  }
  const plen = pts => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
  // Quebra um trecho em retas e arcos; o que não for nem reta nem arco vira curva livre ('B')
  function decompose(pts, o, depth) {
    if (pts.length < 3) return [{ t: 'L', pts }];
    const lf = lineFit(pts), L = plen(pts);
    // trecho curvinho que encaixa num círculo: arco (antes de virar várias retas)
    if (pts.length >= 8 && lf.dev > o.lineTol * 0.45) {
      const cf = circleFit(pts);
      // só é arco se for curvo de verdade (flecha do arco maior que a tolerância de reta)
      const nearlyStraight = false;
      if (cf && !nearlyStraight && cf.dev <= o.arcTol && cf.R > 2 && (L * L / (8 * cf.R) > o.lineTol * 1.2 || lf.dev > o.lineTol)) return [{ t: 'A', pts, fit: cf }];
      if (nearlyStraight) return [{ t: 'L', pts, fit: lf }];
    }
    if (lf.dev <= o.lineTol) return [{ t: 'L', pts, fit: lf }];
    if (depth < 6 && pts.length >= 10) {
      // reta mais longa no começo e no fim
      const longest = (fromStart) => { let lo = 0, hi = pts.length; while (hi - lo > 1) { const m = (lo + hi) >> 1, sl = fromStart ? pts.slice(0, m + 1) : pts.slice(pts.length - 1 - m); if (m >= 2 && lineFit(sl).dev <= o.lineTol * 0.6) lo = m; else if (m < 2) lo = m; else hi = m; } return lo; };
      const k1 = longest(true), k2 = longest(false), minPts = Math.max(5, o.minLine);
      const a = k1 >= minPts ? k1 : 0, b = k2 >= minPts ? k2 : 0;
      if ((a || b) && a + b < pts.length - 2) {
        const out = [];
        if (a) out.push({ t: 'L', pts: pts.slice(0, a + 1), fit: lineFit(pts.slice(0, a + 1)) });
        out.push(...decompose(pts.slice(a, pts.length - b), o, depth + 1));
        if (b) out.push({ t: 'L', pts: pts.slice(pts.length - 1 - b), fit: lineFit(pts.slice(pts.length - 1 - b)) });
        return out;
      }
      // divide no ponto mais longe da corda e tenta de novo (ex.: dois arcos seguidos)
      if (depth < 4) {
        const A0 = pts[0], B0 = pts[pts.length - 1], CL = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]) || 1; let mi = 0, md = -1;
        for (let i = 4; i < pts.length - 4; i++) { const q = pts[i], dd = Math.abs((B0[0] - A0[0]) * (A0[1] - q[1]) - (A0[0] - q[0]) * (B0[1] - A0[1])) / CL; if (dd > md) { md = dd; mi = i; } }
        if (mi) { const l = decompose(pts.slice(0, mi + 1), o, depth + 1), r = decompose(pts.slice(mi), o, depth + 1); if (l.concat(r).every(x => x.t !== 'B') && l.length + r.length <= 4) return l.concat(r); }
      }
    }
    return [{ t: 'B', pts }];
  }
  // retas quase horizontais/verticais (ou 45°) ficam exatamente retas
  function snapLine(fit, deg) {
    const a = Math.atan2(fit.d[1], fit.d[0]) * 180 / Math.PI;
    for (const t of [0, 90, 180, -90, -180, 45, 135, -45, -135]) if (Math.abs(a - t) <= (t % 90 === 0 ? deg : deg * 0.6)) { const r = t * Math.PI / 180; fit.d = [Math.cos(r), Math.sin(r)]; break; }
    return fit;
  }
  const projLine = (f, q) => { const t = (q[0] - f.c[0]) * f.d[0] + (q[1] - f.c[1]) * f.d[1]; return [f.c[0] + f.d[0] * t, f.c[1] + f.d[1] * t]; };
  const interLines = (f, g) => { const den = f.d[0] * g.d[1] - f.d[1] * g.d[0]; if (Math.abs(den) < 0.05) return null; const t = ((g.c[0] - f.c[0]) * g.d[1] - (g.c[1] - f.c[1]) * g.d[0]) / den; return [f.c[0] + f.d[0] * t, f.c[1] + f.d[1] * t]; };
  // arco de círculo de A até B (passando perto de M) em Béziers de no máximo 90°
  function arcBez(c, R, A, B, M, out) {
    const a0 = Math.atan2(A[1] - c[1], A[0] - c[0]), a1 = Math.atan2(B[1] - c[1], B[0] - c[0]), am = Math.atan2(M[1] - c[1], M[0] - c[0]);
    const norm2 = x => { while (x <= -Math.PI) x += 2 * Math.PI; while (x > Math.PI) x -= 2 * Math.PI; return x; };
    let sw = norm2(a1 - a0);
    if (out.pts) { // sentido e tamanho do arco = o que o próprio trecho percorre (evita virar um círculo quase inteiro)
      let t = 0; const P = out.pts; for (let i = 1; i < P.length; i++) t += norm2(Math.atan2(P[i][1] - c[1], P[i][0] - c[0]) - Math.atan2(P[i - 1][1] - c[1], P[i - 1][0] - c[0]));
      const alt = sw > 0 ? sw - 2 * Math.PI : sw + 2 * Math.PI; sw = Math.abs(sw - t) <= Math.abs(alt - t) ? sw : alt;
    } else { const toM = norm2(am - a0); if (Math.sign(toM) !== Math.sign(sw) || Math.abs(toM) > Math.abs(sw)) sw = sw > 0 ? sw - 2 * Math.PI : sw + 2 * Math.PI; }
    const nseg = Math.max(1, Math.ceil(Math.abs(sw) / (Math.PI / 2) - 1e-6)), st = sw / nseg, k = 4 / 3 * Math.tan(st / 4);
    let prev = A, pa = a0;
    for (let i = 1; i <= nseg; i++) {
      const na = a0 + st * i, P = i === nseg ? B : [c[0] + R * Math.cos(na), c[1] + R * Math.sin(na)];
      const r0 = Math.hypot(prev[0] - c[0], prev[1] - c[1]), r1 = Math.hypot(P[0] - c[0], P[1] - c[1]);
      const c1 = [prev[0] - k * r0 * Math.sin(pa), prev[1] + k * r0 * Math.cos(pa)], c2 = [P[0] + k * r1 * Math.sin(na), P[1] - k * r1 * Math.cos(na)];
      out.push(['C', c1, c2, P]); prev = P; pa = na;
    }
  }


  // Douglas-Peucker num contorno fechado → vértices; vértice entre dois lados retos e com dobra forte = canto
  function dpCorners(p, o) {
    const n = p.length; if (n < 12) return [];
    const eps = 0.75 * o.up, minSide = 2.2 * o.up;
    let a = 0, b = 0, far = 0; for (let i = 0; i < n; i += 2) { const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2; if (d > far) { far = d; b = i; } }
    const keep = new Uint8Array(n); keep[a] = keep[b] = 1;
    const rec = (i, j) => { // i→j andando para frente
      const A = p[i], B = p[j % n], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; let md = 0, mi = -1;
      for (let k = i + 1; k < j; k++) { const q = p[k % n], d = Math.abs((B[0] - A[0]) * (A[1] - q[1]) - (A[0] - q[0]) * (B[1] - A[1])) / L; if (d > md) { md = d; mi = k; } }
      if (md > eps && mi > 0) { keep[mi % n] = 1; rec(i, mi); rec(mi, j); }
    };
    rec(a, b); rec(b, a + n);
    const v = []; for (let i = 0; i < n; i++) if (keep[i]) v.push(i);
    const m = v.length; if (m < 3) return [];
    const out = [];
    for (let k = 0; k < m; k++) {
      const i0 = v[(k - 1 + m) % m], i1 = v[k], i2 = v[(k + 1) % m];
      const P0 = p[i0], P1 = p[i1], P2 = p[i2];
      const l1 = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), l2 = Math.hypot(P2[0] - P1[0], P2[1] - P1[1]);
      let t = Math.abs(Math.atan2(P2[1] - P1[1], P2[0] - P1[0]) - Math.atan2(P1[1] - P0[1], P1[0] - P0[0])); if (t > Math.PI) t = 2 * Math.PI - t;
      const deg = t * 180 / Math.PI;
      if (!((l1 >= minSide && l2 >= minSide && deg >= 38) || (Math.min(l1, l2) >= minSide * 0.6 && deg >= 75))) continue;
      // os dois lados precisam ser retos de verdade (numa curva, como no S, o contorno simplificado também faz "cantos")
      const seg = (i, j) => { const r = []; for (let k = i; k !== j; k = (k + 1) % n) r.push(p[k]); r.push(p[j]); return r; };
      const s1 = seg(i0, i1), s2 = seg(i1, i2), cut = (q, fromEnd) => { const k = Math.floor(q.length * 0.3); return fromEnd ? q.slice(0, q.length - k) : q.slice(k); };
      const d1 = s1.length > 4 ? lineFit(cut(s1, true)).dev : 0, d2 = s2.length > 4 ? lineFit(cut(s2, false)).dev : 0;
      if (d1 <= eps * 0.18 && d2 <= eps * 0.18) out.push(i1);
    }
    return out;
  }
  function fitLoop(p, o) {
    if (p.length < o.cornerK * 4) o = Object.assign({}, o, { cornerK: Math.max(2, Math.floor(p.length / 4)), tanK: Math.max(1, Math.min(o.tanK, Math.floor(p.length / 6))) });
    const n = p.length, cs = findCorners(p, o.cornerK, o.cornerDeg);
    // cantos arredondados pela baixa resolução (quina do F, do L…): acha pelo contorno simplificado
    if (o.dpCorners !== false && o.up) {
      for (const i of dpCorners(p, o)) if (!cs.some(j => { const d = Math.abs(i - j); return Math.min(d, n - d) <= o.cornerK; })) cs.push(i);
      cs.sort((a, b) => a - b);
    }
    if (cs.length) sharpen(p, cs, Math.max(2, Math.round(o.cornerK * 0.8)));
    let parts;
    if (cs.length) {
      parts = cs.map((c, i) => { const e = cs[(i + 1) % cs.length], seg = []; for (let j = c; ; j = (j + 1) % n) { seg.push(p[j]); if (j === e && seg.length > 1) break; if (seg.length > n + 1) break; } return seg; });
    } else { // sem cantos (círculo, gota): divide em 2 metades e emenda liso
      const h = Math.floor(n / 2); parts = [p.slice(0, h + 1), p.slice(h).concat([p[0]])];
    }
    if (o.refine && o.stage !== 'assemble') {
      // lado comprido entre dois cantos, quase reto (desvio de ~1 pixel da imagem original) = reta (haste do F, base do L)
      const longStraight = pts => { if (!cs.length || !o.up || pts.length < 5 * o.up) return null; const f = lineFit(pts); if (f.dev > 0.3 * o.up) return null; const cf = circleFit(pts), L = plen(pts); if (cf && cf.R > 0 && L * L / (8 * cf.R) > 0.35 * o.up && cf.dev < f.dev * 0.5) return null; return f; };
      let prims = []; parts.forEach(pts => { if (pts.length < 2) return; const f = longStraight(pts); if (f) prims.push({ t: 'L', pts, fit: f }); else prims.push(...decompose(pts, o, 0)); });
      // pedacinhos minúsculos entre duas partes (sobra de canto) somem: as vizinhas se encontram direto
      if (prims.length > 3) prims = prims.filter((q, i) => { const a = prims[(i + prims.length - 1) % prims.length], b = prims[(i + 1) % prims.length]; return !(plen(q.pts) < o.minLine * 0.9 && (a.t === 'L' || b.t === 'L')); });
      // retas seguidas quase na mesma direção viram uma reta só
      for (let i = 0; i < prims.length && prims.length > 2; i++) { const a = prims[i], b = prims[(i + 1) % prims.length]; if (a.t === 'L' && b.t === 'L') { const m = a.pts.concat(b.pts.slice(1)), f = lineFit(m); if (f.dev <= o.lineTol) { prims.splice(i, 1, { t: 'L', pts: m, fit: f }); prims.splice((i + 1) % prims.length, 1); i--; } } }
      // um círculo inteiro (duas metades com o mesmo centro) vira um só
      prims.forEach(q => { if (q.t === 'L' && q.fit) snapLine(q.fit, o.snapDeg); });
      return { prims, cs, p, parts };
    }
    return assemble(null, p, cs, parts, o);
  }


  // ---- Formas inteiras: se o contorno todo é um círculo, um polígono regular ou uma estrela, troca pela forma perfeita ----
  const K4 = 0.5522847498;
  function circlePath(c, R) {
    const [x, y] = c, k = K4 * R;
    return { start: [x + R, y], segs: [['C', [x + R, y + k], [x + k, y + R], [x, y + R]], ['C', [x - k, y + R], [x - R, y + k], [x - R, y]], ['C', [x - R, y - k], [x - k, y - R], [x, y - R]], ['C', [x + k, y - R], [x + R, y - k], [x + R, y]]], shape: 'circle' };
  }
  function centroid(p) { let A = 0, cx = 0, cy = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], f = a[0] * b[1] - b[0] * a[1]; A += f; cx += (a[0] + b[0]) * f; cy += (a[1] + b[1]) * f; } return A ? [cx / (3 * A), cy / (3 * A)] : p[0]; }
  function wrap(a) { while (a <= -Math.PI) a += 2 * Math.PI; while (a > Math.PI) a -= 2 * Math.PI; return a; }
  function regular(c, R, r, m, phi, star) { // vértices de polígono regular (m lados) ou estrela (m pontas)
    const v = [], N = star ? 2 * m : m;
    for (let i = 0; i < N; i++) { const a = phi + i * 2 * Math.PI / N, rr = star && i % 2 ? r : R; v.push([c[0] + rr * Math.cos(a), c[1] + rr * Math.sin(a)]); }
    return v;
  }
  function polyPath(v, kind) { return { start: v[v.length - 1], segs: v.map(q => ['L', q]), shape: kind }; }
  function snapPhi(phi, step) { // uma ponta reta para cima (ou um lado reto embaixo) quando está quase
    const up = -Math.PI / 2; for (let j = -12; j <= 12; j++) { const t = up + j * step; if (Math.abs(wrap(phi - t)) < 4 * Math.PI / 180) return t; } return phi;
  }
  function detectShape(p, o) {
    const n = p.length; if (n < 24) return null;
    const ar = Math.abs(area(p)); if (ar < 60) return null;
    // 1) círculo
    const cf = circleFit(p);
    if (cf && cf.R > 3) {
      let s2 = 0, mx = 0; for (const q of p) { const e = Math.hypot(q[0] - cf.c[0], q[1] - cf.c[1]) - cf.R; s2 += e * e; mx = Math.max(mx, Math.abs(e)); }
      const rms = Math.sqrt(s2 / n);
      // e precisa ser o círculo INTEIRO (área de círculo), não uma lasquinha fina ao longo de um arco
      if (rms < Math.max(0.35, 0.012 * cf.R) && mx < Math.max(1, 0.04 * cf.R) && Math.abs(ar / (Math.PI * cf.R * cf.R) - 1) < 0.08) return circlePath(cf.c, cf.R);
    }
    // 2) polígono regular / estrela: pontas = picos do raio (distância ao centro), vales = mínimos entre picos
    const c = centroid(p), r0 = p.map(q => Math.hypot(q[0] - c[0], q[1] - c[1]));
    const r = r0.map((_, i) => (r0[(i - 1 + n) % n] + 2 * r0[i] + r0[(i + 1) % n]) / 4);
    const Rm = Math.max(...r), win = Math.max(2, Math.round(n / 50));
    let peaks = [];
    for (let i = 0; i < n; i++) { let ok = true; for (let d = 1; d <= win; d++) if (r[(i + d) % n] > r[i] || r[(i - d + n) % n] > r[i]) { ok = false; break; } if (ok && (!peaks.length || i - peaks[peaks.length - 1] > win)) peaks.push(i); }
    if (peaks.length > 1 && peaks[0] + n - peaks[peaks.length - 1] <= win) peaks.pop();
    const valley = (a, b) => { let bi = a, bv = Infinity; for (let j = a; j !== b; j = (j + 1) % n) if (r[j] < bv) { bv = r[j]; bi = j; } return bi; };
    // só picos com destaque (some ondulação pequena)
    for (let it = 0; it < 3 && peaks.length > 2; it++) {
      const keep = peaks.filter((pk, i) => { const a = peaks[(i - 1 + peaks.length) % peaks.length], b = peaks[(i + 1) % peaks.length]; return r[pk] - Math.max(r[valley(a, pk)], r[valley(pk, b)]) > 0.06 * Rm; });
      if (keep.length === peaks.length) break; peaks = keep;
    }
    const m = peaks.length; if (m < 3 || m > 12) return null;
    const vals = peaks.map((pk, i) => valley(pk, peaks[(i + 1) % m]));
    const ang = i => Math.atan2(p[i][1] - c[1], p[i][0] - c[0]);
    const sgn = area(p) > 0 ? 1 : -1;
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
    const spread = a => { const mm = mean(a); return Math.max(...a.map(x => Math.abs(x - mm))) / (mm || 1); };
    const even = peaks.every((pk, i) => { let g = sgn * (ang(peaks[(i + 1) % m]) - ang(pk)); g = ((g % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return Math.abs(g - 2 * Math.PI / m) < 7 * Math.PI / 180; });
    const RP = peaks.map(i => r0[i]), RV = vals.map(i => r0[i]);
    if (!even || spread(RP) > 0.08) return null;
    const R = mean(RP), rv = mean(RV);
    // pontas de baixa resolução ficam arredondadas: a ponta de verdade é onde os lados retos se cruzam
    const side = (a, b) => { const pts = []; for (let j = a; j !== b; j = (j + 1) % n) pts.push(p[j]); return pts; };
    const trim = pts => { const k = Math.floor(pts.length * 0.2); return pts.slice(k, pts.length - k); };
    const lineDev = pts => { if (pts.length < 3) return 0; const f = lineFit(pts); return f.dev; };
    // estrela: lados retos ponta→vale e vale→ponta
    const isStar = rv / R < Math.cos(Math.PI / m) * 0.9;
    if (isStar && spread(RV) > 0.14) return null;
    const tol = Math.max(1.2, 0.04 * R);
    for (let i = 0; i < m; i++) {
      if (isStar) { if (lineDev(trim(side(peaks[i], vals[i]))) > tol || lineDev(trim(side(vals[i], peaks[(i + 1) % m]))) > tol) return null; }
      else if (lineDev(trim(side(peaks[i], peaks[(i + 1) % m]))) > tol) return null;
    }
    if (!isStar && Math.abs(rv / R - Math.cos(Math.PI / m)) > 0.06) return null;
    // polígono regular = lados do MESMO tamanho (um retângulo não vira quadrado)
    if (!isStar) { const sides = peaks.map((pk, i) => { const q = p[peaks[(i + 1) % m]]; return Math.hypot(q[0] - p[pk][0], q[1] - p[pk][1]); }); if (spread(sides) > 0.06) return null; }
    // forma encostada na beira da imagem (fundo inteiro) não é polígono de desenho
    { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of p) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; } if (o.W && (x0 < 3 || y0 < 3 || x1 > o.W - 4 || y1 > o.H - 4)) return null; }
    // tamanho certo: as pontas reais ficam um pouco além da ponta arredondada → usa o cruzamento dos lados
    let Rt = R, rt = rv;
    if (isStar) {
      const tips = [];
      for (let i = 0; i < m; i++) { const A = lineFit(trim(side(vals[(i - 1 + m) % m], peaks[i]))), B = lineFit(trim(side(peaks[i], vals[i]))), X = interLines(A, B); if (X) tips.push(Math.hypot(X[0] - c[0], X[1] - c[1])); }
      if (tips.length === m && spread(tips) < 0.1) Rt = mean(tips);
      const vs = [];
      for (let i = 0; i < m; i++) { const A = lineFit(trim(side(peaks[i], vals[i]))), B = lineFit(trim(side(vals[i], peaks[(i + 1) % m]))), X = interLines(A, B); if (X) vs.push(Math.hypot(X[0] - c[0], X[1] - c[1])); }
      if (vs.length === m && spread(vs) < 0.15) rt = mean(vs);
    }
    const a0 = peaks.map((pk, i) => ang(pk) - sgn * i * 2 * Math.PI / m);
    const phi = Math.atan2(mean(a0.map(Math.sin)), mean(a0.map(Math.cos)));
    let v = regular(c, Rt, rt, m, snapPhi(phi, 2 * Math.PI / m), isStar);
    if (sgn < 0) v = v.reverse();
    return polyPath(v, isStar ? 'star' : 'polygon');
  }

  // Círculos que se repetem em vários pedaços (ex.: o aro cortado pelas listras) viram UM círculo só, exato
  function globalCircles(all, o) {
    const tolOf = c => Math.max(o.arcTol * 2, c.R * 0.006 + 1);
    const span = (q, c) => { let t = 0; for (let i = 1; i < q.pts.length; i++) { let d = Math.atan2(q.pts[i][1] - c.c[1], q.pts[i][0] - c.c[0]) - Math.atan2(q.pts[i - 1][1] - c.c[1], q.pts[i - 1][0] - c.c[0]); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; t += d; } return Math.abs(t) * 180 / Math.PI; };
    const fits = (q, c) => { const tol = tolOf(c); let dev = 0; for (const [x, y] of q.pts) { const d = Math.abs(Math.hypot(x - c.c[0], y - c.c[1]) - c.R); if (d > dev) { dev = d; if (dev > tol) return -1; } } const sp = span(q, c); return sp < 4 || sp > 300 ? -1 : dev; };
    let pool = all.filter(q => q.pts.length >= 6);
    const cands = [];
    for (const q of pool) { if (q.pts.length < 8) continue; const cf = circleFit(q.pts); if (cf && cf.dev <= o.arcTol * 1.2 && cf.R > 6 && cf.R < 4000) cands.push(cf); }
    // sorteia 3 pedaços e passa um círculo pelos 3 (acha círculos grandes cortados em muitos pedaços)
    let seed = 12345; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    const mids = pool.filter(q => q.pts.length >= 6).map(q => q.pts[q.pts.length >> 1]);
    for (let t = 0; t < 400 && mids.length >= 3; t++) {
      const A = mids[rnd(mids.length)], B = mids[rnd(mids.length)], C = mids[rnd(mids.length)];
      const d = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1])); if (Math.abs(d) < 1e-6) continue;
      const a2 = A[0] ** 2 + A[1] ** 2, b2 = B[0] ** 2 + B[1] ** 2, c2 = C[0] ** 2 + C[1] ** 2;
      const cx = (a2 * (B[1] - C[1]) + b2 * (C[1] - A[1]) + c2 * (A[1] - B[1])) / d, cy = (a2 * (C[0] - B[0]) + b2 * (A[0] - C[0]) + c2 * (B[0] - A[0])) / d, R = Math.hypot(A[0] - cx, A[1] - cy);
      if (R > 20 && R < 4000) cands.push({ c: [cx, cy], R, dev: 0 });
    }
    for (let round = 0; round < 16 && cands.length && pool.length; round++) {
      let best = null, bestScore = 0, bestIn = null;
      for (const c of cands) { let score = 0; const ins = []; for (const q of pool) { if (fits(q, c) >= 0) { score += plen(q.pts); ins.push(q); } } if (ins.length >= 2 && score > bestScore) { bestScore = score; best = c; bestIn = ins; } }
      if (!best || bestScore < 2 * Math.PI * best.R * 0.06 || bestIn.length < 3) break;
      let cf = best, final = bestIn;
      for (let it = 0; it < 3; it++) { const nf = circleFit(final.flatMap(q => q.pts)); if (!nf) break; const nin = pool.filter(q => fits(q, nf) >= 0); if (nin.length < final.length) break; cf = nf; final = nin; }
      if (final.length < 3) break;
      // reta comprida e bem reta continua reta (a curva do círculo nela seria menor que meio pixel)
      for (const q of final) { const L = plen(q.pts); if (q.t === 'L' && L > cf.R * 0.5) continue; q.t = 'A'; q.fit = { c: cf.c, R: cf.R, dev: 0 }; }
      pool = pool.filter(q => !final.includes(q));
      cands.splice(cands.indexOf(best), 1);
      // círculos com o mesmo centro (aro: borda de dentro e de fora)
      const byR = new Map();
      for (const q of pool) { const rs = q.pts.map(([x, y]) => Math.hypot(x - cf.c[0], y - cf.c[1])), mn = Math.min(...rs), mx = Math.max(...rs); if (mx - mn > tolOf(cf) * 2) continue; const key = Math.round((mn + mx) / 2 / 4); (byR.get(key) || byR.set(key, []).get(key)).push(q); }
      const keys = [...byR.keys()].sort((a, b) => a - b), used = new Set();
      for (const k0 of keys) {
        if (used.has(k0)) continue;
        const grp = []; for (const k of [k0 - 1, k0, k0 + 1]) if (byR.has(k) && !used.has(k)) { grp.push(...byR.get(k)); used.add(k); }
        if (grp.length < 3) continue;
        const R = grp.reduce((a, q) => a + q.pts.reduce((b, [x, y]) => b + Math.hypot(x - cf.c[0], y - cf.c[1]), 0), 0) / grp.reduce((a, q) => a + q.pts.length, 0);
        if (grp.reduce((a, q) => a + plen(q.pts), 0) < 2 * Math.PI * R * 0.05) continue;
        let cc = { c: cf.c, R, dev: 0 }, mem = grp.filter(q => fits(q, cc) >= 0);
        for (let it = 0; it < 3; it++) { // reajusta o centro próprio deste círculo e procura mais pedaços dele
          const nf = circleFit(mem.flatMap(q => q.pts)); if (!nf) break; const nm = pool.filter(q => fits(q, nf) >= 0); if (nm.length < mem.length) break; cc = { c: nf.c, R: nf.R, dev: 0 }; mem = nm;
        }
        for (const q of mem) { const L = plen(q.pts); if (q.t === 'L' && L > cc.R * 0.5) continue; q.t = 'A'; q.fit = cc; }
        pool = pool.filter(q => !mem.includes(q) && !grp.includes(q));
      }
    }
  }

  function assemble(prims, p, cs, parts, o) {
    if (prims) {
      const N = prims.length;
      if (N >= 2) {
        // 2) emendas exatas: reta com reta = cruzamento; reta com curva = ponto sobre a reta
        const J = prims.map((q, i) => {
          const nx = prims[(i + 1) % N], orig = q.pts[q.pts.length - 1];
          if (q.t === 'L' && nx.t === 'L') { const X = interLines(q.fit, nx.fit); if (X && Math.hypot(X[0] - orig[0], X[1] - orig[1]) < o.cornerK * 3) return X; return orig; }
          if (q.t === 'L') return projLine(q.fit, orig);
          if (nx.t === 'L') return projLine(nx.fit, orig);
          if (q.t === 'A' && nx.t === 'A') { const r = q.fit, s2 = nx.fit; const pr = (f, P) => { const d = Math.hypot(P[0] - f.c[0], P[1] - f.c[1]) || 1; return [f.c[0] + (P[0] - f.c[0]) * f.R / d, f.c[1] + (P[1] - f.c[1]) * f.R / d]; }; const a = pr(r, orig), b = pr(s2, orig); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
          if (q.t === 'A') { const f = q.fit, d = Math.hypot(orig[0] - f.c[0], orig[1] - f.c[1]) || 1; return [f.c[0] + (orig[0] - f.c[0]) * f.R / d, f.c[1] + (orig[1] - f.c[1]) * f.R / d]; }
          return orig;
        });
        // 3) monta o caminho
        const segs = [];
        prims.forEach((q, i) => {
          const A = J[(i + N - 1) % N], B = J[i];
          if (Math.hypot(B[0] - A[0], B[1] - A[1]) < 0.05) return;
          if (q.t === 'L') segs.push(['L', B]);
          else if (q.t === 'A') { segs.pts = q.pts; arcBez(q.fit.c, q.fit.R, A, B, q.pts[q.pts.length >> 1], segs); delete segs.pts; }
          else {
            const pts = q.pts.slice(); pts[0] = A; pts[pts.length - 1] = B;
            const prv = prims[(i + N - 1) % N], nxt = prims[(i + 1) % N];
            const t1 = prv.t === 'L' && !cs.length ? prv.fit.d : tanStart(pts, o.tanK), t2 = tanEnd(pts, o.tanK);
            const out = []; fitCubic(pts, norm(t1), t2, o.err * o.err, out, 0); for (const c of out) segs.push(['C', c[0], c[1], c[2]]);
          }
        });
        if (segs.length) return { start: J[N - 1], segs };
      }
    }
    const n = p.length;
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
    let opaqueAll = true; for (let i = 0; i < lab.length; i++) if (lab[i] < 0) { opaqueAll = false; break; }
    order.forEach((k, r) => {
      // fundo que cobre a imagem inteira = retângulo exato da imagem (sem filete transparente na beira)
      if (r === 0 && opaqueAll) { layers.push({ k, color: pal[k], paths: [{ start: [0, 0], segs: [['L', [w, 0]], ['L', [w, h]], ['L', [0, h]], ['L', [0, 0]]] }] }); if (o.progress) o.progress(1, order.length); return; }
      // máscara: esta cor + todas as que ficam por cima (assim esta passa por baixo delas)
      const m = new Float32Array(w * h);
      for (let i = 0; i < lab.length; i++) { const v = lab[i]; if (v >= 0 && rank[v] >= r) m[i] = 1; }
      const f = gauss(m, w, h, o.sigma);
      const loops = contours(f, w, h).filter(lp => Math.abs(area(lp)) >= o.minArea);
      o.W = w; o.H = h;
      const fitted = loops.map(lp => { const rp = resample(lp, o.step); return (o.shapes !== false && detectShape(rp, o)) || fitLoop(rp, o); });
      if (o.refine) globalCircles(fitted.filter(x => x.prims).flatMap(x => x.prims), o);
      const paths = fitted.map(x => (x.prims ? assemble(x.prims, x.p, x.cs, x.parts, o) : x));
      if (paths.length) layers.push({ k, color: pal[k], paths });
      if (o.progress) o.progress(r + 1, order.length);
    });
    return layers;
  }

  G.CamomEngine = { vectorize };
})(typeof self !== 'undefined' ? self : window);
