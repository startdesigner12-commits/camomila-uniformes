// ✦ Camom Magic — melhora logos em baixa qualidade e vetoriza (salva .AI, .EPS, .PDF e .SVG).
(function () {
  'use strict';
  const S = { step: 'up', upMode: 'logo', upScale: 4, upSharp: 2, upURL: '', upCanvas: null, src: null, srcURL: '', w: 0, h: 0, up: 1, work: null, result: null, palette: null, busy: false, zoom: 1, split: 50, view: 'split', reqId: 0, name: 'logo' };
  const O = { ai: true, lines: 2, refine: true, bgInside: false, colors: 4, fidelity: 3, clean: 2, smooth: 1, minArea: 4, corners: false, removeBg: false, bgTol: 18, quality: 4 };
  let worker = null, el = null;
  const $ = s => el.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  const toast = t => { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 3500); };

  function getWorker() {
    if (worker) return worker;
    worker = new Worker('magic-worker.js');
    worker.onmessage = e => {
      const m = e.data; if (m.id !== S.reqId) return;
      if (m.progress) { setBusy(m.progress.step, m.progress.pct); return; }
      S.busy = false;
      if (!m.ok) { setBusy(''); toast('Não consegui vetorizar: ' + m.error); return; }
      S.result = m.tracedata; S.palette = m.palette; S.clean = new Uint8ClampedArray(m.clean); S.ms = m.ms;
      setBusy(''); paintResult();
      if (S.step === 'up') makeUpscale();
    };
    worker.onerror = e => { S.busy = false; setBusy(''); toast('Erro no vetorizador: ' + (e.message || '')); };
    return worker;
  }

  // ---------- Tela ----------
  function render(target) {
    el = target;
    if (el.dataset.built) { initCred(); return; }
    el.dataset.built = '1';
    el.innerHTML = `<div class="heading"><div><h1><span class="mg-star">✦</span> Camom Magic <span class="mg-cred" data-cred title="Seus créditos de vetorização"></span></h1><div class="muted">① Melhora a imagem em baixa qualidade (upscale) · ② vetoriza e salva em .AI para o Corel.</div></div><button class="small" data-mg="credadm" hidden>🪙 Créditos da equipe</button></div>
    <div class="mg-steps"><div class="viewsw" role="group"><button data-step="up" class="sel">① Melhorar imagem (Upscale)</button><button data-step="vec">② Vetorizar</button></div><button data-mg="new" class="small" hidden>↺ Nova imagem</button></div>
    <div class="mg">
      <aside class="mg-side card">
        <label class="mg-drop" data-drop><input type="file" accept="image/*" data-mg="file" hidden><span class="mg-drop-ic">⇪</span><b>Abrir imagem</b><small>ou arraste aqui · ou Ctrl+V</small></label>
        <div data-sec="up" class="mg-sec">
          <div class="mg-grp"><div class="mg-l">Tipo de imagem</div><div class="viewsw mg-mini" role="group"><button data-upmode="logo" class="sel">Logo / cores chapadas</button><button data-upmode="foto">Foto / degradê</button><button data-upmode="fiel">Manter igual (só resolução)</button></div><small data-upmode-hint>A logo é redesenhada limpa: cores certas, círculos e retas perfeitos. Confira e aprove antes de vetorizar.</small></div>
          <label class="mg-chk mg-ai" data-aiopt><input type="checkbox" data-ai checked> <span>✦ IA: recuperar detalhes <small class="muted">— redesenha bordas e traços finos sem mudar o desenho (recomendado)</small></span></label>
          <div class="mg-grp"><div class="mg-l">Ampliar</div><div class="viewsw mg-mini" role="group"><button data-upscale="2">2×</button><button data-upscale="4" class="sel">4×</button><button data-upscale="8">8×</button></div></div>
          <div class="mg-grp" data-upsharp-grp hidden><div class="mg-l">Nitidez <b data-v="upSharp">2</b></div><input type="range" min="0" max="4" step="1" value="2" data-upsharp></div>
        </div>
        <div data-sec="vec" class="mg-sec" hidden>
        <div class="mg-grp"><div class="mg-l">Cores <b data-v="colors">${O.colors}</b></div><input type="range" min="1" max="16" step="1" value="${O.colors}" data-o="colors"><small>Quantas cores a logo tem (sem contar o fundo).</small></div>
        <div class="mg-grp"><div class="mg-l">Fidelidade aos traços <b data-v="fidelity">${O.fidelity}</b></div><input type="range" min="1" max="5" step="1" value="${O.fidelity}" data-o="fidelity"><small>1 = mais liso · 5 = segue cada detalhe.</small></div>
        <div class="mg-grp"><div class="mg-l">Limpar ruído / JPG <b data-v="clean">${O.clean}</b></div><input type="range" min="0" max="4" step="1" value="${O.clean}" data-o="clean"></div>
        <div class="mg-grp"><div class="mg-l">Recuperar traços finos <b data-v="lines">${O.lines}</b></div><input type="range" min="0" max="4" step="1" value="${O.lines}" data-o="lines"><small>Realça linhas finas borradas (veios, contornos internos).</small></div>
        <div class="mg-grp"><div class="mg-l">Alisar contornos <b data-v="smooth">${O.smooth}</b></div><input type="range" min="0" max="3" step="1" value="${O.smooth}" data-o="smooth"></div>
        <div class="mg-grp"><div class="mg-l">Ignorar manchinhas até <b data-v="minArea">${O.minArea}</b> px</div><input type="range" min="0" max="120" step="2" value="${O.minArea}" data-o="minArea"></div>
        <div class="mg-grp"><div class="mg-l">Ampliar antes de vetorizar <b data-v="quality">${O.quality}×</b></div><input type="range" min="1" max="4" step="1" value="${O.quality}" data-o="quality"><small>Mais = curvas mais suaves (demora um pouco mais).</small></div>
        </div>
        <div data-sec="vec2" class="mg-sec mg-sec-vec2">
        <label class="mg-chk"><input type="checkbox" data-o="removeBg" ${O.removeBg ? 'checked' : ''}> Tirar o fundo (fica transparente) <small class="muted">— desmarcado mantém o fundo</small></label>
        <label class="mg-chk" data-bgin><input type="checkbox" data-o="bgInside"> Tirar o fundo também de dentro (miolo do A, do O…)</label>
        <div class="mg-grp" data-bgtol><div class="mg-l">Tolerância do fundo <b data-v="bgTol">${O.bgTol}</b></div><input type="range" min="2" max="60" step="1" value="${O.bgTol}" data-o="bgTol"></div>
        <label class="mg-chk" data-vonly><input type="checkbox" data-o="refine" ${O.refine ? 'checked' : ''}> ✦ Refinar traços (retas e círculos perfeitos, poucos nós)</label>
        <label class="mg-chk" data-vonly><input type="checkbox" data-o="corners" ${O.corners ? 'checked' : ''}> Manter cantos retos</label>
        </div>
        <button class="primary mg-go" data-mg="go" disabled>✦ Melhorar</button>
      </aside>
      <section class="mg-main card">
        <div class="mg-bar">
          <div class="viewsw" role="group"><button data-view="split" class="sel">Antes | Depois</button><button data-view="orig">Original</button><button data-view="clean" data-vonly>Cores separadas</button><button data-view="vec">Resultado</button></div>
          <div class="mg-zoom"><button data-z="-">−</button><span data-zv>100%</span><button data-z="+">＋</button><button data-z="fit">Ajustar</button></div>
        </div>
        <div class="mg-scroll"><div class="mg-stage" data-stage><div class="mg-empty">Abra uma logo para começar ✦</div></div></div>
        <div class="mg-busy" data-busy hidden><div class="mg-spin">✦</div><b data-busy-t>Vetorizando…</b><div class="mg-pbar"><div data-busy-p></div></div></div>
        <div class="mg-pal" data-pal></div>
        <div class="mg-out" data-upout hidden>
          <div class="mg-approve" data-approve><b>Ficou igual ao original?</b> <small class="muted">Compare arrastando a divisória.</small>
            <button class="primary" data-mg="tovec">✓ Ficou igual — vetorizar →</button><button data-mg="adjust">✎ Não ficou — ajustar</button></div>
          <button data-upsave="png">💾 Salvar PNG</button><button data-upsave="jpg">💾 Salvar JPG</button>
          <small class="muted" data-upstats></small>
        </div>
        <div class="mg-out" data-out hidden>
          <button class="primary" data-save="ai">💾 Salvar .AI (Corel / Illustrator)</button>
          <button data-save="eps">.EPS</button><button data-save="pdf">.PDF</button><button data-save="svg">.SVG</button><button data-save="png">.PNG grande</button>
          <small class="mg-costtag" data-cost></small><small class="muted" data-stats></small>
        </div>
      </section>
    </div>`;
    bind();
  }

  function bind() {
    el.querySelector('[data-mg=file]').onchange = e => { const f = e.target.files[0]; if (f) loadFile(f); e.target.value = ''; };
    const drop = el.querySelector('[data-drop]'), stage = el.querySelector('.mg-scroll');
    [drop, stage].forEach(z => {
      z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('over'); });
      z.addEventListener('dragleave', () => z.classList.remove('over'));
      z.addEventListener('drop', e => { e.preventDefault(); z.classList.remove('over'); const f = [...(e.dataTransfer.files || [])].find(f => f.type.startsWith('image/')); if (f) loadFile(f); });
    });
    document.addEventListener('paste', e => {
      if (!el.offsetParent) return; // só quando a tela está aberta
      const it = [...(e.clipboardData || {}).items || []].find(i => i.type.startsWith('image/')); if (it) { e.preventDefault(); loadFile(it.getAsFile()); }
    });
    el.querySelectorAll('[data-o]').forEach(inp => {
      const k = inp.dataset.o;
      inp.oninput = () => { O[k] = inp.type === 'checkbox' ? inp.checked : Number(inp.value); const v = el.querySelector(`[data-v=${k}]`); if (v) v.textContent = k === 'quality' ? O[k] + '×' : O[k]; if (k === 'colors') S.palette = null; syncBg(); };
      inp.onchange = () => { if (S.src && !S.busy && k !== 'colors') run(); if (k === 'colors' && S.src) run(); };
    });
    syncBg();
    el.querySelector('[data-mg=go]').onclick = () => run();
    el.querySelectorAll('[data-step]').forEach(b => b.onclick = () => setStep(b.dataset.step));
    el.querySelectorAll('[data-upmode]').forEach(b => b.onclick = () => { S.upMode = b.dataset.upmode; el.querySelectorAll('[data-upmode]').forEach(x => x.classList.toggle('sel', x === b)); el.querySelector('[data-upsharp-grp]').hidden = S.upMode !== 'foto'; el.querySelector('[data-upmode-hint]').textContent = S.upMode === 'fiel' ? 'Não mexe no desenho: só aumenta a resolução e deixa os traços nítidos. Cores, transparência e detalhes ficam iguais aos da imagem original.' : S.upMode === 'foto' ? 'Amplia suave e realça a nitidez (para fotos e artes com degradê).' : 'A logo é redesenhada limpa: cores certas, círculos e retas perfeitos. Confira e aprove antes de vetorizar.'; if (S.src) run(); });
    el.querySelectorAll('[data-upscale]').forEach(b => b.onclick = () => { S.upScale = Number(b.dataset.upscale); el.querySelectorAll('[data-upscale]').forEach(x => x.classList.toggle('sel', x === b)); if (S.src) makeUpscale(); });
    el.querySelector('[data-upsharp]').oninput = e => { S.upSharp = Number(e.target.value); el.querySelector('[data-v=upSharp]').textContent = S.upSharp; };
    el.querySelector('[data-upsharp]').onchange = () => { if (S.src) makeUpscale(); };
    el.querySelectorAll('[data-upsave]').forEach(b => b.onclick = () => saveUp(b.dataset.upsave));
    el.querySelector('[data-ai]').onchange = e => { O.ai = e.target.checked; S.result = null; if (S.src) run(); };
    if (!navigator.gpu) { O.ai = false; const box = el.querySelector('[data-aiopt]'); box.querySelector('input').checked = false; box.querySelector('input').disabled = true; box.querySelector('small').textContent = '— indisponível neste aparelho (precisa de placa de vídeo com WebGPU).'; }
    el.querySelector('[data-mg=tovec]').onclick = () => toVector();
    el.querySelector('[data-mg=adjust]').onclick = () => { S.adjust = true; setStep('up'); toast('Mude cores, fidelidade ou limpeza: a imagem é refeita na hora.'); const sec = el.querySelector('[data-sec=vec]'); if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
    el.querySelector('[data-mg=new]').onclick = () => reset();
    setStep('up');
    initCred();
    el.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { S.view = b.dataset.view; el.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('sel', x === b)); paintStage(); });
    el.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { const z = b.dataset.z; S.zoom = z === 'fit' ? 1 : Math.max(0.5, Math.min(8, S.zoom * (z === '+' ? 1.5 : 1 / 1.5))); applyZoom(); });
    el.querySelectorAll('[data-save]').forEach(b => b.onclick = () => save(b.dataset.save));
  }
  const syncBg = () => { const b = el.querySelector('[data-bgtol]'), c = el.querySelector('[data-bgin]'); if (b) b.hidden = !O.removeBg; if (c) c.hidden = !O.removeBg; };

  function loadFile(f) {
    S.name = (f.name || 'logo').replace(/\.[^.]+$/, '') || 'logo';
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = () => {
      if (S.srcURL) URL.revokeObjectURL(S.srcURL);
      S.src = img; S.srcURL = url; S.result = null; S.palette = null; S.view = 'split';
      el.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('sel', x.dataset.view === 'split'));
      el.querySelector('[data-mg=go]').disabled = false; el.querySelector('[data-mg=new]').hidden = false; S.upURL = ''; S.upCanvas = null; S.aiCanvas = null;
      // sugere a quantidade de cores olhando a imagem
      O.bgInside = !borderIsWhite(img); const bi = el.querySelector('[data-o=bgInside]'); if (bi) bi.checked = O.bgInside;
      O.colors = guessColors(img); const r = el.querySelector('[data-o=colors]'); r.value = O.colors; el.querySelector('[data-v=colors]').textContent = O.colors;
      run();
    };
    img.onerror = () => toast('Não consegui abrir essa imagem.');
    img.src = url;
  }

  // Fundo branco/claro: o miolo branco costuma ser parte da logo (aro branco). Fundo escuro/colorido: miolo é fundo.
  function borderIsWhite(img) {
    const c = document.createElement('canvas'), s = Math.min(1, 200 / Math.max(img.width, img.height)); c.width = Math.max(2, Math.round(img.width * s)); c.height = Math.max(2, Math.round(img.height * s));
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
    let n = 0, wsum = 0; const chk = p => { const i = p * 4; if (d[i + 3] < 128) { wsum++; } else if (d[i] > 225 && d[i + 1] > 225 && d[i + 2] > 225) wsum++; n++; };
    for (let x = 0; x < W; x++) { chk(x); chk((H - 1) * W + x); } for (let y = 0; y < H; y++) { chk(y * W); chk(y * W + W - 1); }
    return wsum / n > 0.6;
  }
  // Estima quantas cores "de verdade" a logo tem: agrupa tons parecidos e ignora os que quase não aparecem.
  // cores reais da imagem (partes chapadas, espaço Lab). Roda numa cópia de até 400 px.
  function seedsOf(img) {
    if (!window.CamomPalette) return null;
    const sc = Math.min(1, 400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const pal = window.CamomPalette.extract(d, c.width, c.height);
    // cor do fundo (borda) — para saber quantas cores são só da logo
    const W = c.width, H = c.height, edge = []; for (let x = 0; x < W; x++) edge.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) edge.push(y * W, y * W + W - 1);
    let r = 0, gg = 0, b = 0; for (const p of edge) { r += d[p * 4]; gg += d[p * 4 + 1]; b += d[p * 4 + 2]; }
    const bgLab = window.CamomPalette.lab(Math.round(r / edge.length), Math.round(gg / edge.length), Math.round(b / edge.length));
    pal.forEach(p => { p.bg = (p.lab[0] - bgLab[0]) ** 2 + (p.lab[1] - bgLab[1]) ** 2 + (p.lab[2] - bgLab[2]) ** 2 < 15 * 15; });
    return pal;
  }
  function guessColors(img) {
    const sp = seedsOf(img);
    if (sp && sp.length) { S.seedImg = img; S.seeds = sp; const logo = sp.filter(p => !(O.removeBg && O.bgInside && p.bg)); return Math.max(1, Math.min(12, logo.length)); }
    return guessColorsOld(img);
  }
  function guessColorsOld(img) {
    const c = document.createElement('canvas'), s = Math.min(1, 220 / Math.max(img.width, img.height));
    c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data, cl = [];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      let best = null, bv = 60 * 60;
      for (const k of cl) { const v = (k.r / k.n - d[i]) ** 2 + (k.g / k.n - d[i + 1]) ** 2 + (k.b / k.n - d[i + 2]) ** 2; if (v < bv) { bv = v; best = k; } }
      if (best) { best.r += d[i]; best.g += d[i + 1]; best.b += d[i + 2]; best.n++; } else cl.push({ r: d[i], g: d[i + 1], b: d[i + 2], n: 1 });
    }
    const tot = cl.reduce((a, k) => a + k.n, 0) || 1;
    let real = cl.filter(k => k.n / tot > 0.006).map(k => [k.r / k.n, k.g / k.n, k.b / k.n, k.n]);
    // fundo chapado = cor que domina a borda: não conta como cor da logo
    if (O.removeBg) {
      const W = c.width, Hh = c.height, edge = []; for (let x = 0; x < W; x++) edge.push(x, (Hh - 1) * W + x); for (let y = 0; y < Hh; y++) edge.push(y * W, y * W + W - 1);
      let br = 0, bg = 0, bb = 0, bn = 0; for (const p of edge) { br += d[p * 4]; bg += d[p * 4 + 1]; bb += d[p * 4 + 2]; bn++; }
      const B = [br / bn, bg / bn, bb / bn]; real = real.filter(k => (k[0] - B[0]) ** 2 + (k[1] - B[1]) ** 2 + (k[2] - B[2]) ** 2 > 45 * 45);
      real.push([...B, 0]); real.bg = true;
    }
    // tom "de passagem" (fica no meio do caminho entre duas cores = borda serrilhada) não conta
    const between = (c0, a, b) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2; if (L2 < 60 * 60) return false; const t = ((c0[0] - a[0]) * ab[0] + (c0[1] - a[1]) * ab[1] + (c0[2] - a[2]) * ab[2]) / L2; if (t < 0.12 || t > 0.88) return false; const q = [a[0] + ab[0] * t - c0[0], a[1] + ab[1] * t - c0[1], a[2] + ab[2] * t - c0[2]]; return q[0] ** 2 + q[1] ** 2 + q[2] ** 2 < 28 * 28; };
    const bigger = real.slice().sort((x, y) => y[3] - x[3]);
    const keep = real.filter(c0 => c0[3] === 0 || !bigger.some(a => a !== c0 && a[3] >= c0[3] && bigger.some(b => b !== c0 && b !== a && b[3] >= c0[3] * 0.5 && between(c0, a, b))));
    const logo = keep.filter(k => k[3] !== 0);
    const hasWhiteBg = false;
    return Math.max(1, Math.min(12, logo.length));
  }

  // Amplia com suavização e manda para o motor.
  function ensureAI() {
    const model = 'geral';
    if (S.aiCanvas && S.aiModel !== model) S.aiCanvas = null; // trocou Logo ↔ Foto: refaz com a IA certa
    if (!O.ai || S.aiCanvas || !window.CamomAI || S.aiOff) return Promise.resolve();
    if (!S.aiPromise) S.aiPromise = doAI().finally(() => { S.aiPromise = null; });
    return S.aiPromise;
  }
  async function doAI() {
    S.busy = true; setBusy('✦ IA recuperando os detalhes… 0%', 2);
    try {
      let src = S.src; const long = Math.max(src.width, src.height);
      if (long > 1200) { const f = 1200 / long, t = document.createElement('canvas'); t.width = Math.round(src.width * f); t.height = Math.round(src.height * f); const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(src, 0, 0, t.width, t.height); src = t; }
      const t0 = performance.now();
      const model = 'geral';
      S.aiCanvas = await window.CamomAI.upscale(src, f => setBusy(`✦ IA recuperando os detalhes… ${Math.round(f * 100)}%`, 2 + f * 60), model); S.aiModel = model;
      S.aiMs = performance.now() - t0;
    } catch (e) { S.aiOff = true; toast('A IA não rodou neste aparelho (' + e.message + '). Usei o modo normal.'); const box = el.querySelector('[data-aiopt]'); if (box) box.querySelector('small').textContent = 'Indisponível neste aparelho.'; }
    S.busy = false;
  }
  // cores-semente para a imagem usada (a da IA é mais nítida → recalcula nela)
  function seedsFor(img) {
    if (S.seedImg !== img) { const sp = seedsOf(img); if (!sp) return null; S.seedImg = img; S.seeds = sp; }
    const ord = (S.seeds || []).filter(p => !(O.removeBg && O.bgInside && p.bg)).concat((S.seeds || []).filter(p => O.removeBg && O.bgInside && p.bg));
    return { show: ord.map(p => p.rgb), map: ord.map(p => p.mrgb || p.rgb) };
  }
  async function run() {
    if (!S.src) return;
    await ensureAI();
    if (S.step === 'up' && (S.upMode === 'foto' || S.upMode === 'fiel')) { makeUpscale(); return; }
    const img = (O.ai && S.aiCanvas) ? S.aiCanvas : S.src, long = Math.max(img.width, img.height);
    const up = Math.min(O.quality, 2600 / long), w = Math.round(img.width * up), h = Math.round(img.height * up);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    // amplia em etapas (2× por vez) para as bordas ficarem mais limpas
    let cur = img, cw = img.width, ch = img.height;
    while (cw * 2 < w) { const t = document.createElement('canvas'); t.width = cw * 2; t.height = ch * 2; const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(cur, 0, 0, t.width, t.height); cur = t; cw = t.width; ch = t.height; }
    // desfoque leve proporcional à ampliação: some o "degrau" dos pixels e o contorno vira curva lisa
    // imagem sem transparência: pinta a cor da borda por baixo (o desfoque nas beiradas não puxa para preto/transparente)
    const edge = isOpaque(img) ? bgColorOf(img) : null;
    if (edge) { g.fillStyle = `rgb(${edge.join(',')})`; g.fillRect(0, 0, w, h); }
    if (O.clean > 0) g.filter = `blur(${(up * (0.12 + O.clean * 0.1)).toFixed(2)}px)`;
    g.drawImage(cur, 0, 0, w, h); g.filter = 'none';
    // recupera traços finos borrados (realce de contraste nas bordas) antes de separar as cores
    if (O.lines > 0) { const c2 = c; const src = g.getImageData(0, 0, w, h), b = document.createElement('canvas'); b.width = w; b.height = h; const bg = b.getContext('2d'); if (edge) { bg.fillStyle = `rgb(${edge.join(',')})`; bg.fillRect(0, 0, w, h); } bg.filter = `blur(${Math.max(1, up * 1.1).toFixed(2)}px)`; bg.drawImage(c2, 0, 0); const bl = bg.getImageData(0, 0, w, h).data, dd = src.data, a = O.lines * 0.55; for (let i = 0; i < dd.length; i += 4) for (let j = 0; j < 3; j++) dd[i + j] = dd[i + j] + a * (dd[i + j] - bl[i + j]); g.putImageData(src, 0, 0); }
    const data = g.getImageData(0, 0, w, h);
    S.w = w; S.h = h; S.up = up;
    // retas só quando são retas mesmo (erro pequeno); curvas aceitam mais desvio = contorno liso
    const fid = { 1: [0.9, 3.2], 2: [0.8, 2.4], 3: [0.7, 1.7], 4: [0.55, 1.1], 5: [0.4, 0.7] }[O.fidelity];
    // no passo ① (melhorar) o contorno segue o desenho bem de perto: nada de simplificar, só tirar o serrilhado
    const upMode = S.step === 'up';
    const opts = { colors: O.colors, clean: O.clean > 2 ? 1 : 0, smooth: O.smooth, minArea: O.minArea * up * up / 2, up, fidelity: O.fidelity, fringe: true, corners: O.corners, removeBg: O.removeBg, lines: O.lines, refine: O.refine, bgInside: O.bgInside, bgTol: O.bgTol, ltres: fid[0] * Math.max(1, up * 0.5), qtres: fid[1] * Math.max(1, up * 0.6), palette: S.palette, seeds: (S.sd = seedsFor(img)) && S.sd.show, seedMap: S.sd && S.sd.map, srcScale: up * (img.width / S.src.width) * (window.__mgSrcFactor || 1) };
    S.busy = true; S.reqId++;
    setBusy('Preparando…', 4);
    try { getWorker().postMessage({ id: S.reqId, data: data.data.buffer, w, h, opts }, [data.data.buffer]); }
    catch (e) { S.busy = false; setBusy(''); toast('Este aparelho não conseguiu rodar o vetorizador.'); }
  }

  function setBusy(t, pct) {
    const b = el.querySelector('[data-busy]'); if (!b) return;
    b.hidden = !t; if (!t) return;
    b.querySelector('[data-busy-t]').textContent = t; b.querySelector('[data-busy-p]').style.width = (pct || 0) + '%';
  }

  // ---------- Desenho do vetor ----------
  const r2 = v => Math.round(v * 100) / 100;
  // camadas na ordem de pintura, já com as cores que a pessoa escolheu
  const layersOf = td => td.layers.map(l => ({ color: (S.palette && S.palette[l.k]) || l.color, paths: l.paths }));
  function svgString(td, withSize = true) {
    const P = p => r2(p[0]) + ' ' + r2(p[1]);
    const body = layersOf(td).map(l => `<path fill="${hex(l.color)}" fill-rule="evenodd" d="${l.paths.map(pa => 'M' + P(pa.start) + pa.segs.map(s => s[0] === 'L' ? 'L' + P(s[1]) : 'C' + P(s[1]) + ' ' + P(s[2]) + ' ' + P(s[3])).join('') + 'Z').join('')}"/>`).join('');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${td.width} ${td.height}"${withSize ? ` width="${td.width}" height="${td.height}"` : ''}><title>${esc(S.name)} - Camom Magic</title>${body}</svg>`;
  }

  function paintResult() {
    const td = S.result; if (!td) return;
    S.svg = svgString(td, false);
    paintStage(); paintPalette();
    const nPaths = td.layers.reduce((a, l) => a + l.paths.length, 0), nCurves = td.layers.reduce((a, l) => a + l.paths.reduce((b, p) => b + p.segs.length, 0), 0);
    el.querySelector('[data-out]').hidden = S.step !== 'vec';
    S.paid = S.paid === td ? td : null; setTimeout(paintCredits, 0);
    el.querySelector('[data-stats]').textContent = `${td.layers.length} cores · ${nPaths} contornos · ${nCurves} curvas · ${(S.ms / 1000).toFixed(1)}s`;
  }

  function cleanURL() {
    if (!S.clean) return '';
    const c = document.createElement('canvas'); c.width = S.w; c.height = S.h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(S.clean), S.w, S.h), 0, 0);
    return c.toDataURL('image/png');
  }

  function paintStage() {
    const st = el.querySelector('[data-stage]'); if (!S.src) return;
    const ar = S.src.height / S.src.width;
    const svg = S.svg ? S.svg.replace('<?xml version="1.0" encoding="UTF-8"?>\n', '') : '';
    const orig = `<img class="mg-img" src="${S.srcURL}" alt="Original">`;
    let html;
    if (S.step === 'up') {
      const upi = S.upURL ? `<img class="mg-img" src="${S.upURL}" alt="Melhorada">` : '';
      if (S.view === 'orig' || !S.upURL) html = orig;
      else if (S.view === 'vec' || S.view === 'clean') html = upi;
      else html = `${orig}<div class="mg-svg mg-clip" style="clip-path:inset(0 0 0 ${S.split}%)">${upi}</div><div class="mg-div" style="left:${S.split}%"><span>◂ ▸</span></div><span class="mg-tag l">ANTES</span><span class="mg-tag r">MELHORADA</span>`;
    } else if (S.view === 'orig' || !S.svg) html = orig;
    else if (S.view === 'clean') html = `<img class="mg-img pix" src="${cleanURL()}" alt="Melhorada">`;
    else if (S.view === 'vec') html = `<div class="mg-svg">${svg}</div>`;
    else html = `${orig}<div class="mg-svg mg-clip" style="clip-path:inset(0 0 0 ${S.split}%)">${svg}</div><div class="mg-div" style="left:${S.split}%"><span>◂ ▸</span></div><span class="mg-tag l">ANTES</span><span class="mg-tag r">DEPOIS</span>`;
    st.innerHTML = `<div class="mg-art" style="aspect-ratio:${S.src.width}/${S.src.height}">${html}</div>`;
    st.dataset.ar = ar;
    applyZoom();
    if (S.view === 'split' && (S.step === 'up' ? S.upURL : S.svg)) {
      const art = st.querySelector('.mg-art');
      const move = ev => { const r = art.getBoundingClientRect(), x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left; S.split = Math.max(0, Math.min(100, x / r.width * 100)); art.querySelector('.mg-clip').style.clipPath = `inset(0 0 0 ${S.split}%)`; art.querySelector('.mg-div').style.left = S.split + '%'; };
      let drag = false;
      art.addEventListener('pointerdown', ev => { drag = true; art.setPointerCapture(ev.pointerId); move(ev); });
      art.addEventListener('pointermove', ev => { if (drag) move(ev); });
      art.addEventListener('pointerup', () => { drag = false; });
    }
  }
  function applyZoom() {
    const st = el.querySelector('[data-stage]'), art = st && st.querySelector('.mg-art'); if (!art) return;
    art.style.width = (S.zoom * 100) + '%';
    el.querySelector('[data-zv]').textContent = Math.round(S.zoom * 100) + '%';
  }

  function paintPalette() {
    const p = el.querySelector('[data-pal]');
    p.innerHTML = `<span class="mg-l">Cores da logo</span>${S.palette.map((c, i) => `<div class="mg-sw"><label style="background:${hex(c)}" title="Trocar a cor"><input type="color" value="${hex(c)}" data-sw="${i}"></label>${S.palette.length > 1 ? `<button data-swrm="${i}" title="Tirar esta cor (junta com a mais parecida)">×</button>` : ''}<small>${hex(c).toUpperCase()}</small></div>`).join('')}<small class="muted">Toque numa cor para trocar · × junta com a mais parecida</small>`;
    p.querySelectorAll('[data-sw]').forEach(inp => inp.oninput = () => { const v = inp.value; S.palette[Number(inp.dataset.sw)] = [1, 3, 5].map(k => parseInt(v.slice(k, k + 2), 16)); inp.parentElement.style.background = v; paintResult(); });
    p.querySelectorAll('[data-swrm]').forEach(b => b.onclick = () => { S.palette.splice(Number(b.dataset.swrm), 1); O.colors = S.palette.length; el.querySelector('[data-o=colors]').value = O.colors; el.querySelector('[data-v=colors]').textContent = O.colors; run(); });
  }

  // ---------- Créditos (100 por pessoa; 5 a 15 por vetorização; o ADM libera mais) ----------
  const me = () => (window.MM_SESSION || {}).username || 'local';
  // só o programador (Cadu) tem crédito ilimitado e libera créditos; a lista fica em app-config.js › developers
  const isDev = () => ((window.APP_CONFIG || {}).developers || ['cadu']).map(x => String(x).toLowerCase()).includes(String(me()).toLowerCase());
  const credKey = u => 'cm-credits-' + String(u).toLowerCase();
  function credOf(u) { try { const v = JSON.parse(localStorage.getItem(credKey(u)) || 'null'); if (v && typeof v.balance === 'number') return v; } catch (_) {} return { balance: 100, used: 0, log: [] }; }
  function credSave(u, v) { v.log = (v.log || []).slice(-40); localStorage.setItem(credKey(u), JSON.stringify(v)); }
  // custo pela complexidade: quantidade de curvas e de cores
  function costOf(td) { const curves = td.layers.reduce((a, l) => a + l.paths.reduce((b, p) => b + p.segs.length, 0), 0); const k = curves + td.layers.length * 150; return k <= 700 ? 5 : k <= 2500 ? 10 : 15; }
  // presentes de créditos definidos em app-config.js › creditGrants (cada um entra uma vez só por pessoa)
  function applyGrants() {
    const sess = window.MM_SESSION || {}, u = me(), list = (window.APP_CONFIG || {}).creditGrants || [];
    if (!u || u === 'local') return;
    let v = null;
    for (const g of list) {
      const ok = g.to === '*' || (g.to === 'admin' && sess.role === 'admin') || (Array.isArray(g.to) && g.to.map(x => String(x).toLowerCase()).includes(String(u).toLowerCase()));
      if (!ok) continue; v = v || credOf(u); v.grants = v.grants || [];
      if (v.grants.includes(g.id)) continue;
      v.grants.push(g.id); v.balance += g.amount; (v.log = v.log || []).push({ t: new Date().toISOString(), d: g.amount, what: 'presente ' + g.id });
      credSave(u, v); toast(`🪙 Você ganhou ${g.amount} créditos no Camom Magic!`);
    }
  }
  function initCred() { // roda sempre que a aba abre (troca de usuário também)
    applyGrants();
    const b = el && el.querySelector('[data-mg=credadm]'); if (!b) return;
    b.hidden = !isDev(); b.onclick = () => creditsAdmin(); paintCredits();
  }
  function paintCredits() {
    const b = el && el.querySelector('[data-cred]'); if (!b) return;
    b.textContent = isDev() ? '🪙 ∞' : `🪙 ${credOf(me()).balance}`;
    b.classList.toggle('low', !isDev() && credOf(me()).balance < 15);
    const cs = el.querySelector('[data-cost]'); if (cs && S.result) { const c = costOf(S.result); cs.textContent = S.paid === S.result ? 'já pago' : `custa ${c} créditos`; }
  }
  async function charge(td) {
    applyGrants();
    if (isDev() || S.paid === td) return true; // outro formato do mesmo vetor não cobra de novo
    const u = me(), v = credOf(u), c = costOf(td);
    if (v.balance < c) { blocked(v.balance, c); return false; }
    v.balance -= c; v.used = (v.used || 0) + c; (v.log = v.log || []).push({ t: new Date().toISOString(), d: -c, what: S.name });
    credSave(u, v); S.paid = td; paintCredits(); toast(`🪙 −${c} créditos · saldo ${v.balance}`);
    return true;
  }
  function blocked(bal, c) {
    const d = document.createElement('div'); d.className = 'mg-block';
    d.innerHTML = `<div class="mg-block-card"><div class="mg-block-ic">🪙</div><h2>Créditos insuficientes</h2><p>Esta vetorização custa <b>${c}</b> créditos e você tem <b>${bal}</b>.</p><p class="mg-block-msg">SOLICITE AO ADM CADU MAIS CRÉDITOS</p><button class="primary">Entendi</button></div>`;
    d.querySelector('button').onclick = () => d.remove(); document.body.append(d);
  }
  // usado pela aba Configurações › Recarregar créditos
  window.CamomCredits = {
    get: u => credOf(u),
    add: (u, n) => { const v = credOf(u); v.balance = Math.max(0, v.balance + n); (v.log = v.log || []).push({ t: new Date().toISOString(), d: n, what: 'recarga' }); credSave(u, v); if (u === me()) paintCredits(); return v.balance; },
    known: () => { const r = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('cm-credits-')) r.push(k.slice(11)); } return r; },
    checkPin: async pin => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('camom-magic|recarga|' + String(pin).trim())); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') === '85083d7fbcf5091bd0f83b8a7657c296f3769889c000886f4a8d5463b3465ae9'; },
  };
  async function creditsAdmin() {
    if (!isDev()) return;
    let users = [];
    try { const supa = window.mmSupabase && window.mmSupabase(); if (supa) { const { data } = await supa.from('malharia_members').select('username,full_name,role'); users = (data || []).filter(u => !((window.APP_CONFIG || {}).developers || ['cadu']).map(x => String(x).toLowerCase()).includes(String(u.username).toLowerCase())); } } catch (_) {}
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('cm-credits-')) { const u = k.slice(11); if (!users.some(x => x.username === u)) users.push({ username: u, full_name: u }); } }
    const d = document.createElement('div'); d.className = 'mg-block';
    const row = u => { const v = credOf(u.username); return `<div class="mg-crow" data-u="${esc(u.username)}"><div><b>${esc(u.full_name || u.username)}</b><small>usuário: ${esc(u.username)} · usou ${v.used || 0}</small></div><span class="mg-cbal">🪙 ${v.balance}</span><div class="mg-cbtn"><button data-add="10">+10</button><button data-add="50">+50</button><button data-add="100">+100</button><button data-add="-10" title="Tirar 10">−10</button></div></div>`; };
    d.innerHTML = `<div class="mg-block-card wide"><h2>🪙 Créditos da equipe</h2><p class="muted">Cada pessoa começa com 100. Cada vetorização salva gasta de 5 a 15, conforme a complexidade. Só você (programador) libera mais.</p><div class="mg-clist">${users.length ? users.map(row).join('') : '<p class="muted">Ninguém da equipe ainda.</p>'}</div><button class="primary" data-close>Fechar</button></div>`;
    d.querySelector('[data-close]').onclick = () => d.remove();
    d.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { const r = b.closest('[data-u]'), u = r.dataset.u, v = credOf(u), n = Number(b.dataset.add); v.balance = Math.max(0, v.balance + n); (v.log = v.log || []).push({ t: new Date().toISOString(), d: n, what: 'ADM' }); credSave(u, v); r.querySelector('.mg-cbal').textContent = `🪙 ${v.balance}`; toast(`${n > 0 ? '+' : ''}${n} créditos para ${u}`); });
    document.body.append(d);
  }

  // ---------- ① Melhorar imagem (upscale) ----------
  function setStep(st) {
    if (S.step !== st && !(st === 'vec' && S.keep && S.result)) { S.result = null; S.svg = ''; S.forStep = st; }
    S.step = st;
    el.querySelectorAll('[data-step]').forEach(b => b.classList.toggle('sel', b.dataset.step === st));
    el.querySelector('[data-sec=up]').hidden = st !== 'up';
    el.querySelector('[data-sec=vec]').hidden = !(st === 'vec' || (st === 'up' && S.upMode === 'logo' && S.adjust));
    el.querySelectorAll('[data-vonly]').forEach(x => { x.hidden = st !== 'vec'; });
    el.querySelector('[data-mg=go]').textContent = st === 'up' ? '✦ Melhorar imagem' : '✦ Vetorizar';
    el.querySelector('[data-upout]').hidden = st !== 'up' || !S.upURL;
    el.querySelector('[data-out]').hidden = st !== 'vec' || !S.result;
    el.querySelector('[data-pal]').hidden = st !== 'vec';
    const kept = st === 'vec' && S.keep && S.result; S.keep = false;
    if (S.src) { if (st === 'up' && !S.upURL) run(); else if (st === 'vec' && !S.result) run(); else if (kept) paintResult(); else paintStage(); }
  }
  function reset() {
    if (S.srcURL) URL.revokeObjectURL(S.srcURL);
    Object.assign(S, { adjust: false, keep: false, aiCanvas: null, aiOff: false, src: null, srcURL: '', result: null, palette: null, svg: '', clean: null, upURL: '', upCanvas: null, view: 'split' });
    el.querySelector('[data-stage]').innerHTML = '<div class="mg-empty">Abra uma logo para começar ✦</div>';
    el.querySelector('[data-pal]').innerHTML = ''; el.querySelector('[data-mg=go]').disabled = true; el.querySelector('[data-mg=new]').hidden = true;
    setStep('up');
    initCred();
  }
  async function makeUpscale() {
    if (!S.src) return;
    const img = S.src, k = S.upScale;
    let W = Math.round(img.width * k), H = Math.round(img.height * k);
    const MAXPX = 48e6; if (W * H > MAXPX) { const f = Math.sqrt(MAXPX / (W * H)); W = Math.round(W * f); H = Math.round(H * f); toast('Imagem muito grande: ampliei o máximo possível.'); }
    setBusy('Melhorando a imagem…', 70);
    await new Promise(r => setTimeout(r, 30));
    try {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      if (S.upMode === 'fiel') {
        // MANTER IGUAL: base = original ampliado em etapas (cores e transparência exatas).
        // Com IA: usa só o brilho/nitidez da IA; a cor (Cb/Cr) e a transparência vêm da base → nenhuma cor muda.
        let cur = img, cw = img.width, ch = img.height;
        while (cw * 2 <= W) { const t = document.createElement('canvas'); t.width = cw * 2; t.height = ch * 2; const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(cur, 0, 0, t.width, t.height); cur = t; cw = t.width; ch = t.height; }
        g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, W, H);
        if (O.ai && S.aiCanvas) {
          const base = g.getImageData(0, 0, W, H), b = base.data;
          const t = document.createElement('canvas'); t.width = W; t.height = H; const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(S.aiCanvas, 0, 0, W, H);
          const a = tg.getImageData(0, 0, W, H).data;
          for (let i = 0; i < b.length; i += 4) {
            if (b[i + 3] === 0) continue;
            const yA = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2], yB = 0.299 * b[i] + 0.587 * b[i + 1] + 0.114 * b[i + 2], d = yA - yB;
            b[i] = Math.max(0, Math.min(255, b[i] + d)); b[i + 1] = Math.max(0, Math.min(255, b[i + 1] + d)); b[i + 2] = Math.max(0, Math.min(255, b[i + 2] + d));
          }
          g.putImageData(base, 0, 0);
        } else sharpen(c, g, 1, k);
        if (O.removeBg) knockBg(g, W, H);
      } else if (S.upMode === 'logo' && S.result) {
        // redesenha a logo a partir do contorno vetorizado: borda nítida em qualquer tamanho
        if (!O.removeBg) { const bg = bgColorOf(img); if (bg) { g.fillStyle = `rgb(${bg.join(',')})`; g.fillRect(0, 0, W, H); } }
        const vi = new Image(); vi.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString(S.result, true)); await vi.decode();
        g.drawImage(vi, 0, 0, W, H);
      } else {
        // foto: com IA usa a imagem refeita por ela; sem IA amplia em etapas e realça a nitidez
        if (O.ai && S.aiCanvas) { g.imageSmoothingQuality = 'high'; g.drawImage(S.aiCanvas, 0, 0, W, H); if (O.removeBg) knockBg(g, W, H); }
        else {
        let cur = img, cw = img.width, ch = img.height;
        while (cw * 2 <= W) { const t = document.createElement('canvas'); t.width = cw * 2; t.height = ch * 2; const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(cur, 0, 0, t.width, t.height); cur = t; cw = t.width; ch = t.height; }
        g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, W, H);
        if (S.upSharp > 0) sharpen(c, g, S.upSharp, k);
        if (O.removeBg) knockBg(g, W, H);
        }
      }
      S.upCanvas = c;
      const blob = await new Promise(r => c.toBlob(r, 'image/png')); if (S.upURL) URL.revokeObjectURL(S.upURL); S.upURL = URL.createObjectURL(blob);
      setBusy(''); paintStage();
      el.querySelector('[data-upout]').hidden = S.step !== 'up';
      el.querySelector('[data-upstats]').textContent = `${img.width}×${img.height} → ${W}×${H} px${O.ai && S.aiCanvas ? ` · ✦ IA (${((S.aiMs || 0) / 1000).toFixed(1)}s)` : ''}`;
    } catch (e) { setBusy(''); toast('Não consegui melhorar: ' + e.message); }
  }
  function isOpaque(img) {
    const c = document.createElement('canvas'), sc = Math.min(1, 200 / Math.max(img.width, img.height)); c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return false; return true;
  }
  // cor do fundo chapado (moldura) ou null
  function bgColorOf(img) {
    const c = document.createElement('canvas'), s = Math.min(1, 300 / Math.max(img.width, img.height)); c.width = Math.max(2, Math.round(img.width * s)); c.height = Math.max(2, Math.round(img.height * s));
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
    let r = 0, gg = 0, b = 0, n = 0; const add = p => { const i = p * 4; if (d[i + 3] < 128) return; r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; };
    for (let x = 0; x < W; x++) { add(x); add((H - 1) * W + x); } for (let y = 0; y < H; y++) { add(y * W); add(y * W + W - 1); }
    return n ? [r / n, gg / n, b / n].map(Math.round) : null;
  }
  function sharpen(c, g, amt, k) {
    const W = c.width, H = c.height, src = g.getImageData(0, 0, W, H), b = document.createElement('canvas'); b.width = W; b.height = H;
    const bg = b.getContext('2d'); bg.filter = `blur(${Math.max(0.8, k * 0.5)}px)`; bg.drawImage(c, 0, 0);
    const bl = bg.getImageData(0, 0, W, H).data, d = src.data, a = amt * 0.45;
    for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = d[i + j] + a * (d[i + j] - bl[i + j]);
    g.putImageData(src, 0, 0);
  }
  function knockBg(g, W, H) {
    const im = g.getImageData(0, 0, W, H), d = im.data, n = W * H, seen = new Uint8Array(n), st = [];
    const cs = [0, W - 1, (H - 1) * W, n - 1].map(p => p * 4), br = cs.reduce((a, i) => a + d[i], 0) / 4, bgc = cs.reduce((a, i) => a + d[i + 1], 0) / 4, bb = cs.reduce((a, i) => a + d[i + 2], 0) / 4, lim = (O.bgTol * 3) ** 2;
    for (let x = 0; x < W; x++) st.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) st.push(y * W, y * W + W - 1);
    while (st.length) { const p = st.pop(); if (seen[p]) continue; seen[p] = 1; const i = p * 4; if ((d[i] - br) ** 2 + (d[i + 1] - bgc) ** 2 + (d[i + 2] - bb) ** 2 > lim) continue; d[i + 3] = 0; const x = p % W; if (x > 0) st.push(p - 1); if (x < W - 1) st.push(p + 1); if (p >= W) st.push(p - W); if (p < n - W) st.push(p + W); }
    g.putImageData(im, 0, 0);
  }
  async function saveUp(kind) {
    if (!S.upCanvas) return;
    let c = S.upCanvas;
    if (kind === 'jpg') { const j = document.createElement('canvas'); j.width = c.width; j.height = c.height; const g = j.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, j.width, j.height); g.drawImage(c, 0, 0); c = j; }
    const blob = await new Promise(r => c.toBlob(r, kind === 'jpg' ? 'image/jpeg' : 'image/png', 0.95));
    await saveBlob(blob, `${S.name} - HD.${kind}`, kind === 'jpg' ? 'image/jpeg' : 'image/png', kind.toUpperCase());
  }
  function toVector() {
    if ((S.upMode === 'foto' || S.upMode === 'fiel') && S.upURL) { // vetoriza a versão melhorada
      const img = new Image(); img.onload = () => { S.src = img; S.srcURL = S.upURL; S.result = null; S.palette = null; S.upURL = ''; setStep('vec'); }; img.src = S.upURL;
    } else { S.keep = S.upMode === 'logo' && !!S.result; setStep('vec'); } // o vetor é exatamente a imagem aprovada
  }

  // ---------- Arquivos ----------
  function geo(td) { const k = 800 / Math.max(td.width, td.height); return { k, W: r2(td.width * k), H: r2(td.height * k) }; }
  // Percorre os caminhos chamando move/line/curve (curvas convertidas para Bézier cúbica), com o Y invertido (PDF/EPS)
  function walk(td, ops) {
    const { k, H } = geo(td), X = v => r2(v * k), Y = v => r2(H - v * k);
    for (const l of layersOf(td)) {
      ops.color(l.color);
      for (const pa of l.paths) {
        ops.move(X(pa.start[0]), Y(pa.start[1]));
        for (const s of pa.segs) { if (s[0] === 'L') ops.line(X(s[1][0]), Y(s[1][1])); else ops.curve(X(s[1][0]), Y(s[1][1]), X(s[2][0]), Y(s[2][1]), X(s[3][0]), Y(s[3][1])); }
        ops.close();
      }
      ops.fill(); // cada cor é um objeto só (com os furos), igual no Corel
    }
  }
  function contentStream(td, ps) {
    const out = [], c3 = v => (v / 255).toFixed(4);
    walk(td, {
      color: c => out.push(ps ? `${c3(c[0])} ${c3(c[1])} ${c3(c[2])} setrgbcolor` : `${c3(c[0])} ${c3(c[1])} ${c3(c[2])} rg`),
      move: (x, y) => out.push(ps ? `newpath ${x} ${y} moveto` : `${x} ${y} m`),
      line: (x, y) => out.push(ps ? `${x} ${y} lineto` : `${x} ${y} l`),
      curve: (a, b, c, d, e, f) => out.push(ps ? `${a} ${b} ${c} ${d} ${e} ${f} curveto` : `${a} ${b} ${c} ${d} ${e} ${f} c`),
      close: () => out.push(ps ? 'closepath' : 'h'),
      fill: () => out.push(ps ? 'eofill' : 'f*'),
    });
    if (ps) { // em PostScript, cada forma começa com newpath só no primeiro contorno
      let first = true; return out.map(l => { if (l.startsWith('newpath')) { const r = first ? l : l.replace('newpath ', ''); first = false; return r; } if (l === 'eofill') first = true; return l; }).join('\n');
    }
    return out.join('\n');
  }
  async function deflate(bytes) {
    if (typeof CompressionStream === 'undefined') return null;
    try { const cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate')); return new Uint8Array(await new Response(cs).arrayBuffer()); } catch (_) { return null; }
  }
  async function pdfBlob(td, forAI) {
    const { W, H } = geo(td), enc = new TextEncoder();
    const raw = enc.encode(contentStream(td, false)), z = await deflate(raw), stream = z || raw;
    const parts = [], offs = []; let len = 0;
    const add = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, f) => { offs[n] = len; add(`${n} 0 obj\n`); f(); add('\nendobj\n'); };
    add('%PDF-1.5\n%\xE2\xE3\xCF\xD3\n');
    const now = new Date(), dt = `D:${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}00`;
    obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
    obj(3, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /TrimBox [0 0 ${W} ${H}] /ArtBox [0 0 ${W} ${H}] /Resources << >> /Contents 4 0 R >>`));
    obj(4, () => { add(`<< /Length ${stream.length}${z ? ' /Filter /FlateDecode' : ''} >>\nstream\n`); add(stream); add('\nendstream'); });
    obj(5, () => add(`<< /Title (${S.name.replace(/[()\\]/g, '')}) /Creator (Camom Magic${forAI ? ' - Adobe Illustrator compatible' : ''}) /Producer (Camom Magic) /CreationDate (${dt}) >>`));
    const xref = len;
    add(`xref\n0 6\n0000000000 65535 f \n` + offs.slice(1, 6).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
    add(`trailer\n<< /Size 6 /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  function epsBlob(td) {
    const { W, H } = geo(td);
    const head = `%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 ${Math.ceil(W)} ${Math.ceil(H)}\n%%HiResBoundingBox: 0 0 ${W} ${H}\n%%Title: ${S.name}\n%%Creator: Camom Magic\n%%Pages: 1\n%%EndComments\n%%Page: 1 1\ngsave\n`;
    return new Blob([head + contentStream(td, true) + '\ngrestore\nshowpage\n%%EOF\n'], { type: 'application/postscript' });
  }
  async function pngBlob(td) {
    const scale = Math.min(4, 6000 / Math.max(td.width, td.height)), img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString(td, true));
    await img.decode();
    const c = document.createElement('canvas'); c.width = Math.round(td.width * scale); c.height = Math.round(td.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return new Promise(r => c.toBlob(r, 'image/png'));
  }
  const b64 = blob => new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(blob); });
  async function save(kind) {
    const td = S.result; if (!td) return;
    if (!(await charge(td))) return;
    const types = { ai: ['application/illustrator', 'Adobe Illustrator (.ai)'], eps: ['application/postscript', 'EPS'], pdf: ['application/pdf', 'PDF'], svg: ['image/svg+xml', 'SVG'], png: ['image/png', 'PNG'] };
    try {
      const blob = kind === 'svg' ? new Blob([svgString(td, true)], { type: 'image/svg+xml' }) : kind === 'eps' ? epsBlob(td) : kind === 'png' ? await pngBlob(td) : await pdfBlob(td, kind === 'ai');
      await saveBlob(blob, `${S.name} - vetor.${kind}`, types[kind][0], types[kind][1]);
    } catch (e) { if (e && e.name !== 'AbortError') toast('Não consegui salvar: ' + e.message); }
  }
  async function saveBlob(blob, name, mime, desc) {
    name = name.replace(/[\\/:*?"<>|]+/g, '-'); const ext = name.split('.').pop();
    try {
      if (window.CamomilaAndroid) { window.CamomilaAndroid.saveFile(name, mime, await b64(blob), false); return; }
      if (window.showSaveFilePicker) {
        const h = await window.showSaveFilePicker({ suggestedName: name, startIn: 'desktop', types: [{ description: desc, accept: { [mime]: ['.' + ext] } }] });
        const w = await h.createWritable(); await w.write(blob); await w.close(); toast(`✓ Salvo: ${name}`); return;
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { if (e && e.name !== 'AbortError') toast('Não consegui salvar: ' + e.message); }
  }

  window.CamomMagic = { render };
})();
