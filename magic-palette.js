/* Camom Magic — descobre as cores reais da logo.
   Usa só as partes "chapadas" da imagem (onde a cor não muda em volta), em espaço de cor Lab
   (parecido com o olho humano). Assim os tons de passagem das bordas não viram cor,
   e cores pequenas mas bem diferentes (o miolo amarelo, uma folhinha verde) não se perdem. */
(function (root) {
  'use strict';
  function lin(v) { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; }
  const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) LIN[i] = lin(i);
  const f3 = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  function lab(r, g, b) {
    const R = LIN[r], G = LIN[g], B = LIN[b];
    const x = f3((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505), y = f3(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f3((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  // d: RGBA (Uint8ClampedArray), w×h. Devolve [{rgb:[r,g,b], lab, share}] da mais usada para a menos usada.
  function extract(d, w, h, o) {
    o = o || {};
    const FLAT = o.flat || 16, T = o.join || 14, MERGE = o.merge || 11;
    const n = w * h, L = new Float32Array(n * 3), op = new Uint8Array(n);
    for (let p = 0; p < n; p++) { const i = p * 4; if (d[i + 3] < 128) continue; op[p] = 1; const c = lab(d[i], d[i + 1], d[i + 2]); L[p * 3] = c[0]; L[p * 3 + 1] = c[1]; L[p * 3 + 2] = c[2]; }
    // pixels chapados: nenhum vizinho com diferença grande
    const flat = [], F2 = FLAT * FLAT;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x; if (!op[p]) continue; let ok = true;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy)), q = yy * w + xx;
        if (!op[q]) continue;
        const e = (L[p * 3] - L[q * 3]) ** 2 + (L[p * 3 + 1] - L[q * 3 + 1]) ** 2 + (L[p * 3 + 2] - L[q * 3 + 2]) ** 2;
        if (e >= F2) { ok = false; break; }
      }
      if (ok) flat.push(p);
    }
    if (!flat.length) for (let p = 0; p < n; p++) if (op[p]) flat.push(p);
    if (!flat.length) return [];
    // histograma em caixinhas de 4 unidades de Lab → agrupa a partir das mais cheias
    const bins = new Map();
    for (const p of flat) { const k = Math.round(L[p * 3] / 4) + ',' + Math.round(L[p * 3 + 1] / 4) + ',' + Math.round(L[p * 3 + 2] / 4); bins.set(k, (bins.get(k) || 0) + 1); }
    const order = [...bins.entries()].sort((a, b) => b[1] - a[1]);
    let C = [];
    for (const [k] of order) { const c = k.split(',').map(v => Number(v) * 4); if (!C.some(cc => d2(cc, c) < T * T)) C.push(c); if (C.length > 40) break; }
    // k-means nos pixels chapados
    const N = flat.length, asg = new Int16Array(N);
    let W = [];
    for (let it = 0; it < 8; it++) {
      const acc = C.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < N; i++) { const p = flat[i] * 3, v = [L[p], L[p + 1], L[p + 2]]; let bi = 0, bv = Infinity; for (let j = 0; j < C.length; j++) { const e = d2(C[j], v); if (e < bv) { bv = e; bi = j; } } asg[i] = bi; const a = acc[bi]; a[0] += v[0]; a[1] += v[1]; a[2] += v[2]; a[3]++; }
      C = C.map((c, j) => (acc[j][3] ? [acc[j][0] / acc[j][3], acc[j][1] / acc[j][3], acc[j][2] / acc[j][3]] : c)); W = acc.map(a => a[3]);
    }
    // junta grupos muito parecidos (o mais pesado fica)
    const alias = C.map((_, j) => j);
    let changed = true;
    while (changed) {
      changed = false; const idx = C.map((_, j) => j).filter(j => W[j] > 0).sort((a, b) => W[b] - W[a]);
      outer: for (let a = 0; a < idx.length; a++) for (let b = a + 1; b < idx.length; b++) {
        const i = idx[a], j = idx[b];
        if (d2(C[i], C[j]) < MERGE * MERGE) { C[i] = C[i].map((v, t) => (v * W[i] + C[j][t] * W[j]) / (W[i] + W[j])); W[i] += W[j]; W[j] = 0; for (let q = 0; q < alias.length; q++) if (alias[q] === j) alias[q] = i; changed = true; break outer; }
      }
    }
    const minW = Math.max(o.minPx || 8, N * (o.minShare || 0.0015));
    let keep = C.map((_, j) => j).filter(j => W[j] >= minW);
    // tira tom secundário (bem menor e parecido com outro) e tom de passagem (no meio do caminho entre duas cores)
    const btw = (c, a, b) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2; if (L2 < 400) return false; const t = ((c[0] - a[0]) * ab[0] + (c[1] - a[1]) * ab[1] + (c[2] - a[2]) * ab[2]) / L2; if (t < 0.08 || t > 0.92) return false; return (a[0] + ab[0] * t - c[0]) ** 2 + (a[1] + ab[1] * t - c[1]) ** 2 + (a[2] + ab[2] * t - c[2]) ** 2 < 169; };
    keep = keep.filter(j => !keep.some(i => i !== j && W[i] >= 4 * W[j] && d2(C[i], C[j]) < 22 * 22)
      && !keep.some(i => i !== j && W[i] > W[j] && keep.some(k => k !== j && k !== i && W[k] > W[j] * 0.5 && btw(C[j], C[i], C[k]))));
    // cor de cada grupo = mediana RGB dos seus pixels chapados (cor exata, sem escurecer)
    const out = keep.map(j => {
      const rs = [], gs = [], bs = [];
      for (let i = 0; i < N; i++) if (alias[asg[i]] === j) { const q = flat[i] * 4; rs.push(d[q]); gs.push(d[q + 1]); bs.push(d[q + 2]); if (rs.length > 20000) break; }
      const med = a => { a.sort((x, y) => x - y); return a[a.length >> 1] || 0; };
      let rgb = [med(rs), med(gs), med(bs)]; const mrgb = rgb.slice(); // mrgb = cor medida (para separar os pixels); rgb = cor final mostrada
      // cor clara borrada (letra branca em fundo escuro): a cor real é a parte mais clara, não a média com o fundo
      if (C[j][0] > 75 && rs.length > 20) { const idx = rs.map((_, i) => i).sort((x, y) => (rs[x] + gs[x] + bs[x]) - (rs[y] + gs[y] + bs[y])), k = idx[Math.floor(idx.length * 0.85)]; rgb = [rs[k], gs[k], bs[k]]; const L2 = lab(rgb[0], rgb[1], rgb[2]); if (L2[0] > 90 && Math.hypot(L2[1], L2[2]) < 12) rgb = [255, 255, 255]; }
      // quase branco sem cor (branco com reflexo do fundo, JPG) = branco puro
      if (C[j][0] > 90 && Math.hypot(C[j][1], C[j][2]) < 9) rgb = [255, 255, 255];
      return { rgb, mrgb, lab: C[j], share: W[j] / N };
    });
    // a cor mais clara de todas, quase sem cor e bem clara = era branco (foto escura/lavada não chega no branco)
    if (out.length > 1) { const li = out.reduce((m, c, i) => (c.lab[0] > out[m].lab[0] ? i : m), 0), c = out[li]; const L3 = lab(c.rgb[0], c.rgb[1], c.rgb[2]); if (L3[0] > 78 && Math.hypot(L3[1], L3[2]) < 12) c.rgb = [255, 255, 255]; }
    return out.sort((a, b) => b.share - a.share);
  }
  root.CamomPalette = { extract, lab };
})(typeof self !== 'undefined' ? self : window);
