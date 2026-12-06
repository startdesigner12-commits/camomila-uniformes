// Camom Magic · motor de vetorização (roda em segundo plano para a tela não travar).
// Etapas: limpar a imagem (sem perder as bordas) → separar as cores → alisar os contornos → vetorizar.
importScripts('vendor/imagetracer.js');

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

// Pinta cada pixel com a cor mais próxima do conjunto e devolve o índice de cada pixel (-1 = transparente).
function mapToPalette(d, n, pal) {
  const lab = new Int16Array(n);
  for (let p = 0; p < n; p++) {
    const i = p * 4; if (d[i + 3] < 128) { lab[p] = -1; continue; }
    let bi = 0, bv = Infinity; for (let j = 0; j < pal.length; j++) { const c = pal[j], v = dist2(d[i], d[i + 1], d[i + 2], c[0], c[1], c[2]); if (v < bv) { bv = v; bi = j; } }
    lab[p] = bi;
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

// Tira as "cores de borda": tons misturados que só aparecem como uma faixa fina entre duas cores
// (efeito do serrilhado/JPG). Cada pixel delas vira a cor vizinha que mais aparece.
function removeFringe(lab, w, h, pal, thin) {
  const K = pal.length, area = new Float64Array(K), per = new Float64Array(K);
  for (let p = 0; p < lab.length; p++) {
    const v = lab[p]; if (v < 0) continue; area[v]++;
    const x = p % w, y = (p / w) | 0;
    if ((x > 0 && lab[p - 1] !== v) || (x < w - 1 && lab[p + 1] !== v) || (y > 0 && lab[p - w] !== v) || (y < h - 1 && lab[p + w] !== v)) per[v]++;
  }
  const fr = new Uint8Array(K); let any = false;
  for (let k = 0; k < K; k++) if (area[k] && area[k] / Math.max(1, per[k]) < thin) { fr[k] = 1; any = true; }
  if (!any) return { lab, keep: pal.map((_, i) => i) };
  for (let pass = 0; pass < 40; pass++) {
    let left = 0; const nxt = Int16Array.from(lab);
    for (let p = 0; p < lab.length; p++) {
      const v = lab[p]; if (v < 0 || !fr[v]) continue;
      const x = p % w, y = (p / w) | 0, c = new Map();
      for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) { const q = lab[yy * w + xx]; if (q === -1 || (q >= 0 && !fr[q])) c.set(q, (c.get(q) || 0) + 1); }
      if (c.size) { let bq = v, bc = -1; c.forEach((n, q) => { if (n > bc) { bc = n; bq = q; } }); nxt[p] = bq; } else left++;
    }
    lab = nxt; if (!left) break;
  }
  return { lab, keep: pal.map((_, i) => i).filter(i => !fr[i]) };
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
    if (opts.removeBg) { prog('Tirando o fundo…', 22); removeBackground(d, w, h, opts.bgTol); }
    prog('Separando as cores…', 35);
    let pal = opts.palette && opts.palette.length ? opts.palette : quantize(d, n, opts.colors);
    pal = pal.map(snap);
    if (!(opts.palette && opts.palette.length)) { // junta cores quase iguais (dois tons do mesmo vermelho, por exemplo)
      const out = []; for (const c of pal) { if (!out.some(o => dist2(o[0], o[1], o[2], c[0], c[1], c[2]) < 9 * 28 * 28)) out.push(c); } pal = out;
    }
    let lab = mapToPalette(d, n, pal);
    prog('Alisando os traços…', 52);
    if (!(opts.palette && opts.palette.length) && opts.fringe) {
      const r = removeFringe(lab, w, h, pal, 0.9 * (opts.up || 1) + 0.8);
      if (r.keep.length < pal.length) { // reindexa só as cores que ficaram
        const map = new Int16Array(pal.length).fill(-1); r.keep.forEach((k, i) => { map[k] = i; });
        lab = r.lab.map(v => (v < 0 ? -1 : map[v])); pal = r.keep.map(k => pal[k]);
      }
    }
    if (opts.smooth > 0) lab = modeFilter(lab, w, h, opts.smooth > 2 ? 2 : 1, opts.smooth > 1 ? 2 : 1);
    despeckle(lab, w, h, Math.round(opts.minArea));
    // monta a imagem limpa (só as cores escolhidas) para o vetorizador e para a prévia
    const clean = new Uint8ClampedArray(n * 4);
    for (let p = 0; p < n; p++) { const v = lab[p], i = p * 4; if (v < 0) { clean[i + 3] = 0; continue; } const c = pal[v]; clean[i] = c[0]; clean[i + 1] = c[1]; clean[i + 2] = c[2]; clean[i + 3] = 255; }
    prog('Vetorizando…', 68);
    const tpal = pal.map(c => ({ r: c[0], g: c[1], b: c[2], a: 255 })).concat([{ r: 0, g: 0, b: 0, a: 0 }]);
    const td = T.imagedataToTracedata({ width: w, height: h, data: clean }, {
      pal: tpal, colorquantcycles: 1, ltres: opts.ltres, qtres: opts.qtres, pathomit: Math.round(opts.minArea / 2), rightangleenhance: opts.corners,
      layering: 0, blurradius: 0, strokewidth: 0, linefilter: false, roundcoords: 2,
    });
    prog('Pronto', 100);
    self.postMessage({ id, ok: true, tracedata: { layers: td.layers, palette: td.palette, width: td.width, height: td.height }, palette: pal, clean: clean.buffer, ms: Date.now() - t0 }, [clean.buffer]);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
