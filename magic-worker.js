// Camom Magic · motor de vetorização (roda em segundo plano para a tela não travar).
// Etapas: limpar a imagem (sem perder as bordas) → separar as cores → alisar os contornos → vetorizar.
importScripts('vendor/imagetracer.js', 'magic-engine.js', 'magic-palette.js');

const T = self.ImageTracer;

// Distância entre duas cores (rápida, boa para logos)
const dist2 = (r1, g1, b1, r2, g2, b2) => { const dr = r1 - r2, dg = g1 - g2, db = b1 - b2; return 2 * dr * dr + 4 * dg * dg + 3 * db * db; };

// Remove o fundo: cor que encosta na borda da imagem, dentro de uma tolerância, vira transparente.
function removeBackground(d, w, h, tol) {
  const seen = new Uint8Array(w * h), st = [];
  // cor de fundo = média dos cantos
  const cs = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => (y * w + x) * 4);
  const br = cs.reduce((a, i) => a + d[i], 0) / 4, bg = cs.reduce((a, i) => a + d[i + 1], 0) / 4, bb = cs.reduce((a, i) => a + d[i + 2], 0) / 4;
  const lim = tol * tol * 9;
  const ok = p => { const i = p * 4; return d[i + 3] < 20 || dist2(d[i], d[i + 1], d[i + 2], br, bg, bb) <= lim; };
  for (let x = 0; x < w; x++) { st.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { st.push(y * w, y * w + w - 1); }
  while (st.length) {
    const p = st.pop(); if (seen[p]) continue; seen[p] = 1;
    if (!ok(p)) continue;
    d[p * 4 + 3] = 0;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) st.push(p - 1); if (x < w - 1) st.push(p + 1); if (y > 0) st.push(p - w); if (y < h - 1) st.push(p + w);
  }
}

// Cor do fundo chapado: a cor que mais aparece na moldura da imagem (se ela domina a moldura)
function borderColor(d, w, h) {
  const bins = new Map(), add = p => { const i = p * 4; if (d[i + 3] < 128) return; const k = (d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | (d[i + 2] >> 3); const b = bins.get(k) || [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; bins.set(k, b); };
  const m = Math.max(1, Math.round(Math.min(w, h) * 0.01)); let tot = 0;
  for (let t = 0; t < m; t++) { for (let x = 0; x < w; x++) { add(t * w + x); add((h - 1 - t) * w + x); tot += 2; } for (let y = 0; y < h; y++) { add(y * w + t); add(y * w + w - 1 - t); tot += 2; } }
  // junta bins vizinhos com a cor do maior
  let best = null; bins.forEach(b => { if (!best || b[3] > best[3]) best = b; });
  if (!best) return null;
  const c = [best[0] / best[3], best[1] / best[3], best[2] / best[3]]; let near = 0;
  bins.forEach(b => { if (dist2(b[0] / b[3], b[1] / b[3], b[2] / b[3], c[0], c[1], c[2]) < 9 * 24 * 24) near += b[3]; });
  return near / tot > 0.6 ? c.map(Math.round) : null;
}

// Separa as cores (k-means++), ignorando o que ficou transparente.
function quantize(d, n, k) {
  const idx = []; for (let p = 0; p < n; p++) if (d[p * 4 + 3] >= 128) idx.push(p);
  if (!idx.length) return [];
  const step = Math.max(1, Math.floor(idx.length / 60000)), sample = [];
  for (let i = 0; i < idx.length; i += step) { const q = idx[i] * 4; sample.push([d[q], d[q + 1], d[q + 2]]); }
  k = Math.min(k, sample.length);
  // k-means++ (determinístico: começa pela cor mais escura)
  let first = sample.reduce((a, c) => (c[0] + c[1] + c[2] < a[0] + a[1] + a[2] ? c : a), sample[0]);
  const C = [first.slice()];
  const dmin = new Float64Array(sample.length).fill(Infinity);
  while (C.length < k) {
    const c = C[C.length - 1]; let far = 0, fi = 0;
    for (let i = 0; i < sample.length; i++) { const s = sample[i], v = dist2(s[0], s[1], s[2], c[0], c[1], c[2]); if (v < dmin[i]) dmin[i] = v; if (dmin[i] > far) { far = dmin[i]; fi = i; } }
    if (far === 0) break;
    C.push(sample[fi].slice());
  }
  for (let it = 0; it < 12; it++) {
    const acc = C.map(() => [0, 0, 0, 0]);
    for (const s of sample) { let bi = 0, bv = Infinity; for (let j = 0; j < C.length; j++) { const c = C[j], v = dist2(s[0], s[1], s[2], c[0], c[1], c[2]); if (v < bv) { bv = v; bi = j; } } const a = acc[bi]; a[0] += s[0]; a[1] += s[1]; a[2] += s[2]; a[3]++; }
    let moved = 0;
    acc.forEach((a, j) => { if (a[3]) { const nc = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; moved += Math.abs(nc[0] - C[j][0]) + Math.abs(nc[1] - C[j][1]) + Math.abs(nc[2] - C[j][2]); C[j] = nc; } });
    if (moved < 1) break;
  }
  return C.map(c => c.map(Math.round));
}

function seededPalette(d, n, seeds, k) {
  const pal = seeds.slice(0, Math.max(1, k)).map(c => c.slice());
  if (pal.length >= k) return pal;
  const idx = []; for (let p = 0; p < n; p += 7) if (d[p * 4 + 3] >= 128) idx.push(p);
  while (pal.length < k) { // a cor mais distante das que já temos
    let far = 0, fc = null;
    for (const p of idx) { const q = p * 4; let m = Infinity; for (const c of pal) { const v = dist2(d[q], d[q + 1], d[q + 2], c[0], c[1], c[2]); if (v < m) m = v; } if (m > far) { far = m; fc = [d[q], d[q + 1], d[q + 2]]; } }
    if (!fc || far < 9 * 25 * 25) break; pal.push(fc);
  }
  return pal;
}

// Faixa fina grudada na beira da imagem (borda preta de print, sombra) → vira a cor vizinha
function removeBorderStrips(lab, w, h) {
  const n = lab.length, seen = new Uint8Array(n), st = [], lim = Math.max(3, Math.round(Math.min(w, h) * 0.015));
  for (let s0 = 0; s0 < n; s0++) {
    const v = lab[s0]; if (seen[s0] || v < 0) continue;
    const px = []; let x0 = w, x1 = 0, y0 = h, y1 = 0; const nbc = new Map(); st.push(s0); seen[s0] = 1;
    while (st.length) { const p = st.pop(); px.push(p); const x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) { if (q < 0) continue; const u = lab[q]; if (u === v) { if (!seen[q]) { seen[q] = 1; st.push(q); } } else if (u >= 0) nbc.set(u, (nbc.get(u) || 0) + 1); } }
    const touches = x0 === 0 || y0 === 0 || x1 === w - 1 || y1 === h - 1;
    const thin = (x1 - x0 + 1) <= lim || (y1 - y0 + 1) <= lim;
    if (!touches || !thin || px.length > n * 0.05) continue;
    let bu = -1, bc = 0; nbc.forEach((k, u) => { if (k > bc) { bc = k; bu = u; } }); if (bu >= 0) for (const p of px) lab[p] = bu;
  }
  return lab;
}

// Lasquinhas: pedaço fino e pequeno de uma cor colado na beira de outra (anel de JPG: azul/amarelo na borda do vermelho) → vira a cor vizinha
function removeSlivers(lab, w, h, thin, maxArea) {
  const n = lab.length, comp = new Int32Array(n).fill(-1), st = [];
  let id = 0;
  for (let s0 = 0; s0 < n; s0++) {
    if (comp[s0] >= 0 || lab[s0] < 0) continue;
    const v = lab[s0], px = []; let per = 0; const nbc = new Map(); st.push(s0); comp[s0] = id;
    while (st.length) {
      const p = st.pop(); px.push(p); const x = p % w, y = (p / w) | 0; let edge = false;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q < 0) { edge = true; continue; } const u = lab[q];
        if (u !== v) { edge = true; if (u >= 0) nbc.set(u, (nbc.get(u) || 0) + 1); continue; }
        if (comp[q] < 0) { comp[q] = id; st.push(q); }
      }
      if (edge) per++;
    }
    id++;
    if (px.length > maxArea || px.length / Math.max(1, per) >= thin) continue;
    let tot = 0, bu = -1, bc = 0; nbc.forEach((k, u) => { tot += k; if (k > bc) { bc = k; bu = u; } });
    if (bu >= 0 && bc >= 0.6 * tot && tot >= 0.25 * per) for (const p of px) lab[p] = bu;
  }
  return lab;
}

// Pinta cada pixel com a cor mais próxima do conjunto e devolve o índice de cada pixel (-1 = transparente).
function mapToPalette(d, n, pal, wDark) {
  // a cor mais escura (normalmente as linhas) ganha um pouco de peso: traço fino não some
  let dark = -1; if (wDark) { let lm = Infinity; pal.forEach((c, j) => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; if (l < lm) { lm = l; dark = j; } }); }
  const K = pal.length, lab = new Int16Array(n), cache = new Map();
  // pixel de borda = mistura de DUAS cores (ex.: branco da letra + verde do fundo). Ele vai para uma dessas duas,
  // nunca para uma terceira cor que por acaso fica perto da mistura (auréola dourada em volta da letra branca)
  const pick = (r, g, b) => {
    let bi = 0, bv = Infinity; for (let j = 0; j < K; j++) { const c = pal[j]; let v = dist2(r, g, b, c[0], c[1], c[2]); if (j === dark) v *= wDark; if (v < bv) { bv = v; bi = j; } }
    if (K < 3 || bv < 30 * 30) return bi;
    let best = bi, bs = bv * 0.45;
    for (let a = 0; a < K; a++) for (let e = a + 1; e < K; e++) {
      const A = pal[a], B = pal[e], ab0 = B[0] - A[0], ab1 = B[1] - A[1], ab2 = B[2] - A[2], L2 = ab0 * ab0 + ab1 * ab1 + ab2 * ab2; if (L2 < 2500) continue;
      const t = ((r - A[0]) * ab0 + (g - A[1]) * ab1 + (b - A[2]) * ab2) / L2; if (t < 0.05 || t > 0.95) continue;
      const q = dist2(r, g, b, A[0] + ab0 * t, A[1] + ab1 * t, A[2] + ab2 * t);
      if (q < bs) { bs = q; best = t < 0.5 ? a : e; }
    }
    return best;
  };
  for (let p = 0; p < n; p++) {
    const i = p * 4; if (d[i + 3] < 128) { lab[p] = -1; continue; }
    const key = (d[i] >> 2) << 12 | (d[i + 1] >> 2) << 6 | (d[i + 2] >> 2);
    let v = cache.get(key); if (v === undefined) { v = pick(d[i], d[i + 1], d[i + 2]); cache.set(key, v); }
    lab[p] = v;
  }
  return lab;
}

// Alisa os contornos: cada pixel vira a cor que mais aparece ao redor (tira serrilhado e sujeira do JPG).
function modeFilter(lab, w, h, r, passes) {
  let a = Int16Array.from(lab), b = new Int16Array(lab.length);
  const cnt = new Int32Array(70);
  for (let ps = 0; ps < passes; ps++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      cnt.fill(0); let best = a[y * w + x], bc = 0;
      for (let yy = Math.max(0, y - r); yy <= Math.min(h - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(w - 1, x + r); xx++) {
        const v = a[yy * w + xx] + 1, c = ++cnt[v]; if (c > bc) { bc = c; best = v - 1; }
      }
      b[y * w + x] = best;
    }
    const t = a; a = b; b = t;
  }
  return a;
}

// Tira manchinhas pequenas (ilhas de poucos pixels) juntando com a cor vizinha.
function despeckle(lab, w, h, minArea) {
  const seen = new Uint8Array(lab.length), st = [], comp = [];
  for (let s = 0; s < lab.length; s++) {
    if (seen[s]) continue; const v = lab[s]; comp.length = 0; st.push(s); seen[s] = 1;
    const nb = new Map();
    while (st.length) {
      const p = st.pop(); comp.push(p); const x = p % w, y = (p / w) | 0;
      const ns = []; if (x > 0) ns.push(p - 1); if (x < w - 1) ns.push(p + 1); if (y > 0) ns.push(p - w); if (y < h - 1) ns.push(p + w);
      for (const q of ns) { if (lab[q] === v) { if (!seen[q]) { seen[q] = 1; st.push(q); } } else nb.set(lab[q], (nb.get(lab[q]) || 0) + 1); }
    }
    if (comp.length < minArea && nb.size) { let bv = v, bc = -1; nb.forEach((c, k) => { if (c > bc) { bc = c; bv = k; } }); for (const p of comp) lab[p] = bv; }
  }
}

// Tira as "faixas de borda": pedaços finos de um tom misturado (serrilhado/JPG) entre duas cores ou em volta
// da logo. Olha cada pedaço separado: se for fino demais para ser desenho, vira a cor vizinha (ou fundo).
function removeFringe(lab, w, h, thin, mid) {
  const n = lab.length, comp = new Int32Array(n).fill(-1), st = [], fr = new Uint8Array(n);
  let id = 0;
  for (let s0 = 0; s0 < n; s0++) {
    if (comp[s0] >= 0 || lab[s0] < 0) continue;
    const v = lab[s0], px = []; let per = 0; st.push(s0); comp[s0] = id;
    while (st.length) {
      const p = st.pop(); px.push(p); const x = p % w, y = (p / w) | 0; let edge = false;
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb) { if (q < 0) { edge = true; continue; } if (lab[q] !== v) { edge = true; continue; } if (comp[q] < 0) { comp[q] = id; st.push(q); } }
      if (edge) per++;
    }
    // só tira se for um tom "de passagem" (meio-termo entre duas cores); traço fino de verdade fica
    if (mid[v] && px.length / Math.max(1, per) < thin) for (const p of px) fr[p] = 1;
    id++;
  }
  let out = lab;
  for (let pass = 0; pass < 60; pass++) {
    let left = 0, changed = 0; const nxt = Int16Array.from(out);
    for (let p = 0; p < n; p++) {
      if (!fr[p]) continue;
      const x = p % w, y = (p / w) | 0, c = new Map();
      for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) { const q = yy * w + xx; if (!fr[q]) c.set(out[q], (c.get(out[q]) || 0) + 1); }
      if (c.size) { let bq = out[p], bc = -1; c.forEach((k, q) => { if (k > bc) { bc = k; bq = q; } }); nxt[p] = bq; fr[p] = 2; changed++; } else left++;
    }
    for (let p = 0; p < n; p++) if (fr[p] === 2) fr[p] = 0;
    out = nxt; if (!left || !changed) break;
  }
  return out;
}

// Cores quase brancas viram branco puro, quase pretas viram preto (fica mais limpo para impressão)
const snap = c => (c[0] > 232 && c[1] > 232 && c[2] > 232 ? [255, 255, 255] : c[0] < 22 && c[1] < 22 && c[2] < 22 ? [0, 0, 0] : c);

self.onmessage = e => {
  const { id, data, w, h, opts } = e.data;
  try {
    const t0 = Date.now(), n = w * h;
    let img = { width: w, height: h, data: new Uint8ClampedArray(data) };
    const prog = (step, pct) => self.postMessage({ id, progress: { step, pct } });
    prog('Limpando a imagem…', 10);
    // Suaviza ruído e marcas de compressão sem borrar as bordas (desfoque seletivo)
    if (opts.clean > 0) img = T.blur(img, Math.min(5, opts.clean), 28 + opts.clean * 6);
    const d = img.data;
    // Fundo chapado: a cor que domina a borda da imagem. Some em todo lugar (inclusive dentro do "A", do "o"…).
    let bgc = null, floodBg = null;
    if (opts.removeBg) {
      prog('Achando o fundo…', 22);
      bgc = borderColor(d, w, h);
      if (bgc && !opts.bgInside) { removeBackground(d, w, h, opts.bgTol); floodBg = bgc; bgc = null; } // só o fundo de fora (preserva partes da mesma cor dentro da logo)
      else if (bgc) { const lim = opts.bgTol * opts.bgTol * 9; for (let p = 0; p < n; p++) { const i = p * 4; if (dist2(d[i], d[i + 1], d[i + 2], bgc[0], bgc[1], bgc[2]) <= lim) d[i + 3] = 0; } }
      else removeBackground(d, w, h, opts.bgTol);
    }
    prog('Separando as cores…', 35);
    // cores reais (achadas nas partes chapadas da imagem original); se pedirem mais cores, completa com k-means
    let pal = opts.palette && opts.palette.length ? opts.palette : opts.seeds && opts.seeds.length ? seededPalette(d, n, opts.seedMap && opts.seedMap.length === opts.seeds.length ? opts.seedMap : opts.seeds, opts.colors) : quantize(d, n, opts.colors);
    if (bgc) { // devolve os pixels de borda (meio-tom entre logo e fundo) para decidir no "meio do caminho"
      for (let p = 0; p < n; p++) d[p * 4 + 3] = 255;
      pal = pal.filter(c => dist2(c[0], c[1], c[2], bgc[0], bgc[1], bgc[2]) > 9 * 30 * 30);
      // tom de passagem entre o fundo e uma cor da logo (borda serrilhada) não é cor: decide no meio do caminho
      const between = (c, a, b) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2; if (L2 < 3600) return false; const t = ((c[0] - a[0]) * ab[0] + (c[1] - a[1]) * ab[1] + (c[2] - a[2]) * ab[2]) / L2; if (t < 0.1 || t > 0.9) return false; return (a[0] + ab[0] * t - c[0]) ** 2 + (a[1] + ab[1] * t - c[1]) ** 2 + (a[2] + ab[2] * t - c[2]) ** 2 < 30 * 30; };
      if (pal.length > 1) pal = pal.filter(c => !pal.some(o => o !== c && between(c, bgc, o)));
    }
    pal = pal.map(snap);
    if (!(opts.palette && opts.palette.length)) { // junta cores quase iguais (dois tons do mesmo vermelho, por exemplo)
      const out = []; for (const c of pal) { if (!out.some(o => dist2(o[0], o[1], o[2], c[0], c[1], c[2]) < 9 * 28 * 28)) out.push(c); } pal = out;
    }
    // com fundo chapado, as linhas finas da cor do fundo (veios, contornos internos) ganham um pouco de peso para não sumirem
    let lab = mapToPalette(d, n, bgc ? pal.concat([bgc]) : pal, pal.length + (bgc ? 1 : 0) >= 2 ? Math.max(0.55, 1 - 0.1 * (opts.lines || 0)) : 0);
    // separou com a cor medida; mostra a cor final (ex.: branco lavado da foto → branco puro)
    if (opts.seeds && opts.seedMap && opts.seeds.length === opts.seedMap.length) pal = pal.map(c => { const k = opts.seedMap.findIndex(m => m[0] === c[0] && m[1] === c[1] && m[2] === c[2]); return k >= 0 ? opts.seeds[k].slice() : c; });
    // cor exata de cada parte = o tom que mais aparece nela (a média escurece por causa das bordas borradas)
    if (!(opts.palette && opts.palette.length) && !(opts.seeds && opts.seeds.length)) { // com sementes as cores já são exatas (mediana das partes chapadas)
      const K = pal.length + (bgc ? 1 : 0), bins = Array.from({ length: K }, () => new Map());
      for (let p = 0; p < n; p += 2) { const v = lab[p]; if (v < 0) continue; const i = p * 4, k = (d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | (d[i + 2] >> 3), m = bins[v], e = m.get(k); if (e) { e[0] += d[i]; e[1] += d[i + 1]; e[2] += d[i + 2]; e[3]++; } else m.set(k, [d[i], d[i + 1], d[i + 2], 1]); }
      for (let v = 0; v < pal.length; v++) { let best = null; bins[v].forEach(e => { if (!best || e[3] > best[3]) best = e; }); if (best && best[3] > 20) pal[v] = snap([best[0] / best[3], best[1] / best[3], best[2] / best[3]].map(Math.round)); }
    }
    if (bgc) { const B = pal.length; for (let p = 0; p < n; p++) if (lab[p] === B) lab[p] = -1; }
    prog('Alisando os traços…', 52);
    if (opts.fringe) {
      const refs = pal.concat(bgc ? [bgc] : (opts.removeBg ? [[255, 255, 255]] : []));
      const btw = (c, a, b) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2; if (L2 < 3600) return false; const t = ((c[0] - a[0]) * ab[0] + (c[1] - a[1]) * ab[1] + (c[2] - a[2]) * ab[2]) / L2; if (t < 0.12 || t > 0.88) return false; return (a[0] + ab[0] * t - c[0]) ** 2 + (a[1] + ab[1] * t - c[1]) ** 2 + (a[2] + ab[2] * t - c[2]) ** 2 < 32 * 32; };
      // tom de passagem, ou tom parecido com o fundo que foi tirado (auréola clara em volta das letras)
      const mid = pal.map(c => refs.some(a => a !== c && refs.some(b => b !== c && b !== a && btw(c, a, b))) || (floodBg && dist2(c[0], c[1], c[2], floodBg[0], floodBg[1], floodBg[2]) < 9 * 40 * 40));
      if (mid.some(Boolean)) lab = removeFringe(lab, w, h, 0.55 * (opts.up || 1) + 0.3, mid);
    }
    if (floodBg) { // ilhas pequenas da cor do fundo, soltas no transparente (auréola/sujeira em volta das letras) → somem
      const lim = Math.max(40, n * 0.0015), seen = new Uint8Array(n), st = [], px = [];
      const like = pal.map(c => dist2(c[0], c[1], c[2], floodBg[0], floodBg[1], floodBg[2]) < 9 * 40 * 40);
      for (let s0 = 0; s0 < n; s0++) {
        const v = lab[s0]; if (seen[s0] || v < 0 || !like[v]) continue;
        px.length = 0; let tr = 0, oth = 0; st.push(s0); seen[s0] = 1;
        while (st.length) { const p = st.pop(); px.push(p); const x = p % w, y = (p / w) | 0;
          for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) { if (q < 0) { tr++; continue; } const u = lab[q]; if (u === v) { if (!seen[q]) { seen[q] = 1; st.push(q); } } else if (u < 0) tr++; else oth++; } }
        if (px.length < lim && tr >= oth) for (const p of px) lab[p] = -1;
      }
    }
    { // tira do conjunto as cores que sumiram
      const used = new Uint8Array(pal.length); for (const v of lab) if (v >= 0) used[v] = 1;
      if (used.some(u => !u)) { const map = new Int16Array(pal.length).fill(-1); let k = 0; pal.forEach((_, i) => { if (used[i]) map[i] = k++; }); lab = lab.map(v => (v < 0 ? -1 : map[v])); pal = pal.filter((_, i) => used[i]); }
    }
    lab = removeBorderStrips(lab, w, h);
    if (pal.length > 2) lab = removeSlivers(lab, w, h, 0.6 * (opts.up || 1) + 0.4, n * 0.004);
    if (opts.smooth > 0) lab = modeFilter(lab, w, h, opts.smooth > 2 ? 2 : 1, opts.smooth > 1 ? 2 : 1);
    despeckle(lab, w, h, Math.round(opts.minArea));
    // monta a imagem limpa (só as cores escolhidas) para o vetorizador e para a prévia
    const clean = new Uint8ClampedArray(n * 4);
    for (let p = 0; p < n; p++) { const v = lab[p], i = p * 4; if (v < 0) { clean[i + 3] = 0; continue; } const c = pal[v]; clean[i] = c[0]; clean[i + 1] = c[1]; clean[i + 2] = c[2]; clean[i + 3] = 255; }
    prog('Vetorizando com precisão…', 66);
    // up = quanto a imagem de trabalho foi ampliada; sc = tamanho de 1 pixel da imagem ORIGINAL (com IA, a imagem já vem 4× maior)
    const up = opts.up || 1, fid = opts.fidelity || 3, sc = Math.max(up, opts.srcScale || up);
    const layers = self.CamomEngine.vectorize(lab, w, h, pal, {
      sigma: [0, 1.4, 1.05, 0.8, 0.65, 0.5][fid] * Math.max(1, up * 0.45 + (sc - up) * 0.12),   // alisa só o degrau do pixel
      step: 1,
      err: [0, 2.2, 1.5, 1.0, 0.7, 0.45][fid] * Math.max(1, sc * 0.4),     // erro máximo das curvas, em px
      lineTol: 0.6 * Math.max(1, sc * 0.4),
      refine: opts.refine !== false, arcTol: 0.9 * Math.max(1, sc * 0.45), snapDeg: 5, minLine: Math.max(6, Math.round(sc * 3)),
      cornerK: Math.max(3, Math.round(sc * 1.5)), cornerDeg: opts.corners ? 38 : 55, tanK: Math.max(2, Math.round(sc)), up: sc,
      minArea: Math.max(4, opts.minArea),
      progress: (a, b) => prog(`Vetorizando com precisão… (${a}/${b})`, 66 + Math.round(30 * a / b)),
    });
    prog('Pronto', 100);
    self.postMessage({ id, ok: true, tracedata: { engine: 2, layers, width: w, height: h }, palette: pal, clean: clean.buffer, ms: Date.now() - t0 }, [clean.buffer]);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
