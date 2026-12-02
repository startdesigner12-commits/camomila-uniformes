/* CAMOMILA UNIFORMES — Aparência: temas prontos, cores, fundo, cantos, fonte e tamanho do texto.
   Fica salvo em "cm-appearance" (e a foto de fundo em "cm-appearance-image"), que sobem para a nuvem
   junto com os outros dados: a mesma aparência vale para toda a equipe, em todos os aparelhos. */
(() => {
  'use strict';
  const app = window.APP_CONFIG || {}, base = app.colors || {};
  const KEY = 'cm-appearance', IMG = 'cm-appearance-image';
  const root = document.documentElement;

  const PRESETS = [
    { id: 'noite', name: 'Camomila noite', colors: { bg: base.bg || '#1d1a18', panel: base.panel || '#272320', panel2: base.panel2 || '#322d29', text: base.text || '#f6f1e8', muted: base.muted || '#b3a99d', line: base.line || '#463f39', prod: base.accent || '#f5c518', terc: base.accentTerceirizacao || '#8cc152' }, bgStyle: 'liso' },
    { id: 'dia', name: 'Camomila dia', colors: { bg: '#faf6ee', panel: '#ffffff', panel2: '#f4eee3', text: '#3d3833', muted: '#847b70', line: '#e6ddcd', prod: '#f5c518', terc: '#5e9a24' }, bgStyle: 'flores' },
    { id: 'linho', name: 'Linho', colors: { bg: '#f1e9dc', panel: '#fbf7f0', panel2: '#ece2d1', text: '#4a4038', muted: '#8e8173', line: '#dccfbb', prod: '#e0a800', terc: '#6b8f3a' }, bgStyle: 'degrade' },
    { id: 'campo', name: 'Campo verde', colors: { bg: '#141d17', panel: '#1c2820', panel2: '#25342a', text: '#eef5e9', muted: '#a3b5a6', line: '#34473a', prod: '#f5c518', terc: '#f1e7d0' }, bgStyle: 'degrade' },
    { id: 'lavanda', name: 'Lavanda', colors: { bg: '#1c1a24', panel: '#252231', panel2: '#2f2b3e', text: '#f3f0fa', muted: '#aaa4bd', line: '#423d55', prod: '#f5c518', terc: '#b39ddb' }, bgStyle: 'flores' },
    { id: 'branco', name: 'Branco limpo', colors: { bg: '#f5f5f2', panel: '#ffffff', panel2: '#efefeb', text: '#2b2b2b', muted: '#77776f', line: '#e0e0da', prod: '#f5c518', terc: '#4e8a10' }, bgStyle: 'liso' },
  ];
  const DEFAULT = () => ({ preset: 'noite', colors: { ...PRESETS[0].colors }, bgStyle: 'liso', bgDim: 0.55, radius: 'suave', font: 'padrao', size: 'normal', logo: 'auto' });
  const FONTS = {
    padrao: { label: 'Padrão', css: 'Inter' },
    arredondada: { label: 'Arredondada', css: '"Nunito"', g: 'Nunito:wght@400;600;700;800' },
    moderna: { label: 'Moderna', css: '"Poppins"', g: 'Poppins:wght@400;500;600;700' },
    classica: { label: 'Clássica', css: '"Lora"', g: 'Lora:wght@400;500;600;700' },
  };
  const SIZES = { menor: '13px', normal: '14px', maior: '15.5px' };

  // ---------- cores ----------
  const hex = h => { h = String(h || '').trim().replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return /^[0-9a-f]{6}$/i.test(h) ? '#' + h.toLowerCase() : null; };
  const rgb = h => { h = hex(h) || '#000000'; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const toHex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const lum = h => { const c = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
  const rgba = (h, al) => { const c = rgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${al})`; };
  const textOn = h => contrast(h, '#2a2420') >= contrast(h, '#ffffff') ? '#2a2420' : '#ffffff';
  // Cor de destaque usada como TEXTO: escurece (fundo claro) ou clareia (fundo escuro) até ler bem.
  function ink(accent, panel) {
    const toward = lum(panel) > 0.4 ? '#000000' : '#ffffff'; let c = accent;
    for (let i = 1; i <= 10 && contrast(c, panel) < 3.2; i++) c = mix(accent, toward, i * 0.08);
    return c;
  }

  // ---------- salvar / ler ----------
  function load() {
    let v = null; try { v = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    const d = DEFAULT(); if (!v || typeof v !== 'object') return d;
    return { ...d, ...v, colors: { ...d.colors, ...(v.colors || {}) } };
  }
  const loadImage = () => { try { return localStorage.getItem(IMG) || ''; } catch (_) { return ''; } };
  let draft = null, draftImage = null;   // mudanças ainda não salvas (só enquanto a aba Aparência está aberta)
  const panelOpen = () => !!document.querySelector('[data-theme-panel]');
  const current = () => (draft && panelOpen() ? draft : (draft = null, draftImage = null, load()));
  const currentImage = () => (draftImage !== null && panelOpen() ? draftImage : loadImage());

  // ---------- fundo ----------
  function flowersSvg(c) {
    const petal = rgba(c.text, lum(c.bg) > 0.4 ? 0.07 : 0.05), mid = rgba(c.prod, 0.16);
    const flower = (x, y, r, rot) => { let p = ''; for (let i = 0; i < 12; i++) p += `<ellipse cx="0" cy="${-r * 0.62}" rx="${r * 0.2}" ry="${r * 0.45}" transform="rotate(${i * 30})"/>`; return `<g transform="translate(${x} ${y}) rotate(${rot})"><g fill="${petal}">${p}</g><circle r="${r * 0.28}" fill="${mid}"/></g>`; };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260">${flower(40, 46, 24, 0)}${flower(190, 90, 16, 15)}${flower(110, 190, 30, 8)}${flower(236, 226, 12, 30)}${flower(18, 200, 10, 0)}</svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  }
  function pageBackground(t, img) {
    const c = t.colors;
    if (t.bgStyle === 'degrade') return `radial-gradient(circle at 0% 0%, ${rgba(c.prod, 0.16)} 0, transparent 42%), radial-gradient(circle at 100% 100%, ${rgba(c.terc, 0.14)} 0, transparent 45%), ${c.bg}`;
    if (t.bgStyle === 'flores') return `${flowersSvg(c)} 0 0/260px 260px, radial-gradient(circle at 10% 0%, ${rgba(c.prod, 0.10)} 0, transparent 40%), ${c.bg}`;
    if (t.bgStyle === 'imagem' && img) { const veil = rgba(c.bg, Math.max(0, Math.min(0.92, Number(t.bgDim) || 0))); return `linear-gradient(${veil}, ${veil}) fixed, url("${img}") center/cover no-repeat fixed, ${c.bg}`; }
    return c.bg;
  }

  // ---------- aplicar ----------
  let fontLoaded = {};
  function apply(area) {
    if (area) apply.area = area;
    const t = current(), c = t.colors, terc = (apply.area || document.body && document.body.dataset.currentArea) === 'terceirizacao';
    const acc = terc ? c.terc : c.prod, s = root.style;
    const vars = { '--bg': c.bg, '--panel': c.panel, '--panel2': c.panel2, '--text': c.text, '--muted': c.muted, '--line': c.line,
      '--accent': acc, '--accent-text': textOn(acc), '--accent-ink': ink(acc, c.panel), '--acc-prod': c.prod, '--acc-terc': c.terc,
      '--page-bg': pageBackground(t, currentImage()), '--fs': SIZES[t.size] || SIZES.normal, '--ff': (FONTS[t.font] || FONTS.padrao).css,
      '--radius': { retos: '6px', suave: '16px', redondos: '22px' }[t.radius] || '16px' };
    for (const k in vars) s.setProperty(k, vars[k]);
    const light = lum(c.bg) > 0.4;
    root.classList.toggle('theme-light', light);
    root.classList.remove('corners-retos', 'corners-suave', 'corners-redondos'); root.classList.add('corners-' + (t.radius || 'suave'));
    const f = FONTS[t.font];
    if (f && f.g && !fontLoaded[t.font]) { fontLoaded[t.font] = 1; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${f.g}&display=swap`; document.head.append(l); }
    const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = c.panel;
    const useOriginal = t.logo === 'original' || (t.logo === 'auto' && lum(c.panel) > 0.4);
    document.querySelectorAll('img.logo').forEach(i => { const src = useOriginal ? (app.logoPrint || app.logo) : app.logo; if (i.getAttribute('src') !== src) i.src = src; });
  }

  // ---------- painel da aba Aparência ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const COLOR_FIELDS = [
    ['Fundo e cartões', [['bg', 'Fundo da tela'], ['panel', 'Cartões e menu'], ['panel2', 'Botões e caixas internas'], ['line', 'Linhas e bordas']]],
    ['Texto', [['text', 'Texto principal'], ['muted', 'Texto de apoio']]],
    ((app.tabs || {}).terceirizacao === false ? ['Cor de destaque', [['prod', 'Botões e destaques']]] : ['Cores das áreas', [['prod', 'Produção própria'], ['terc', 'Terceirização']]]),
  ];
  const seg = (name, value, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-th="${name}" data-v="${v}" class="${value === v ? 'sel' : ''}">${l}</button>`).join('')}</div>`;
  const dirty = () => JSON.stringify(draft) !== JSON.stringify(load()) || (draftImage !== null && draftImage !== loadImage());

  function swatch(p) {
    const c = p.colors;
    return `<button type="button" class="th-preset ${draft.preset === p.id ? 'sel' : ''}" data-th-preset="${p.id}" style="--p-bg:${c.bg};--p-panel:${c.panel};--p-line:${c.line};--p-text:${c.text};--p-muted:${c.muted};--p-a:${c.prod};--p-b:${c.terc}">
      <span class="th-mini"><i class="side"></i><i class="card1"></i><i class="card2"></i><i class="dot a"></i><i class="dot b"></i></span><b>${esc(p.name)}</b></button>`;
  }

  function renderPanel(el) {
    if (!draft) { draft = load(); draftImage = null; }
    const t = draft, img = currentImage();
    el.innerHTML = `<div data-theme-panel>
      <div class="card"><h2>Temas prontos</h2><p class="hint" style="margin-top:-6px">Toque num tema para ver na hora. Depois ajuste o que quiser abaixo.</p><div class="th-presets">${PRESETS.map(swatch).join('')}</div></div>
      <div class="card"><h2>Cores</h2><div class="th-groups">${COLOR_FIELDS.map(([title, list]) => `<div><h3 class="th-h3">${title}</h3>${list.map(([k, l]) => `<label class="th-color"><input type="color" data-th-color="${k}" value="${esc(t.colors[k])}"><span>${l}</span><input class="th-hex" data-th-hex="${k}" value="${esc(t.colors[k])}" maxlength="7" spellcheck="false" aria-label="${l} (código)"></label>`).join('')}</div>`).join('')}</div>
        <p class="hint">O texto dos botões coloridos (preto ou branco) é escolhido sozinho para sempre dar para ler.</p></div>
      <div class="card"><h2>Fundo</h2>${seg('bgStyle', t.bgStyle, [['liso', 'Liso'], ['degrade', 'Degradê'], ['flores', 'Flores'], ['imagem', 'Foto']])}
        <div class="th-photo" ${t.bgStyle === 'imagem' ? '' : 'hidden'}>
          <div class="th-photo-row"><span class="th-thumb" style="${img ? `background-image:url('${img}')` : ''}">${img ? '' : 'sem foto'}</span>
            <div class="actions"><label class="btnlike">📷 Escolher foto<input type="file" accept="image/*" data-th-file hidden></label>${img ? '<button type="button" data-th-act="img-del">Tirar foto</button>' : ''}</div></div>
          <label>Suavizar a foto (para o texto continuar legível)<input type="range" min="0" max="0.92" step="0.02" data-th-range="bgDim" value="${t.bgDim}"></label>
        </div></div>
      <div class="card"><h2>Detalhes</h2><div class="th-details">
        <div><h3 class="th-h3">Cantos</h3>${seg('radius', t.radius, [['retos', 'Retos'], ['suave', 'Suaves'], ['redondos', 'Bem redondos']])}</div>
        <div><h3 class="th-h3">Tamanho do texto</h3>${seg('size', t.size, [['menor', 'Menor'], ['normal', 'Normal'], ['maior', 'Maior']])}</div>
        <div><h3 class="th-h3">Letra</h3>${seg('font', t.font, Object.entries(FONTS).map(([k, f]) => [k, f.label]))}</div>
        <div><h3 class="th-h3">Logo no menu</h3>${seg('logo', t.logo, [['auto', 'Automática'], ['claro', 'Letras claras'], ['original', 'Original']])}</div>
      </div></div>
      <div class="th-bar"><span class="muted" data-th-status>${dirty() ? 'Você está vendo uma prévia. Salve para manter.' : 'Aparência salva. Vale para toda a equipe.'}</span>
        <div class="actions"><button type="button" data-th-act="default">Voltar ao padrão Camomila</button><button type="button" data-th-act="undo" ${dirty() ? '' : 'disabled'}>Desfazer</button><button type="button" class="primary" data-th-act="save" ${dirty() ? '' : 'disabled'}>Salvar aparência</button></div></div>
    </div>`;
    apply();
  }

  function rerender() { const el = document.querySelector('[data-theme-panel]'); if (el) renderPanel(el.parentElement); }
  function refreshBar() {
    const st = document.querySelector('[data-th-status]'); if (!st) return; const d = dirty();
    st.textContent = d ? 'Você está vendo uma prévia. Salve para manter.' : 'Aparência salva. Vale para toda a equipe.';
    document.querySelector('[data-th-act=save]').disabled = !d; document.querySelector('[data-th-act=undo]').disabled = !d;
  }
  function setColor(k, v, fromHex) {
    const h = hex(v); if (!h) return;
    draft.colors[k] = h; draft.preset = 'custom';
    const ci = document.querySelector(`[data-th-color="${k}"]`), hi = document.querySelector(`[data-th-hex="${k}"]`);
    if (ci && ci.value !== h) ci.value = h; if (hi && !fromHex) hi.value = h;
    document.querySelectorAll('.th-preset.sel').forEach(b => b.classList.remove('sel'));
    apply(); refreshBar();
  }
  function shrinkImage(file) {
    return new Promise((res, rej) => {
      const r = new FileReader(); r.onerror = () => rej(new Error('Não deu para ler a foto.'));
      r.onload = () => { const im = new Image(); im.onerror = () => rej(new Error('Esse arquivo não é uma foto.')); im.onload = () => {
        const max = 1600, sc = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement('canvas');
        cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        let q = 0.78, out = cv.toDataURL('image/jpeg', q); while (out.length > 520000 && q > 0.4) { q -= 0.08; out = cv.toDataURL('image/jpeg', q); }
        res(out); }; im.src = r.result; };
      r.readAsDataURL(file);
    });
  }
  const toast = msg => { const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; document.body.append(el); setTimeout(() => el.remove(), 2600); };

  document.addEventListener('click', e => {
    if (!panelOpen()) return;
    const p = e.target.closest('[data-th-preset]');
    if (p) { const pr = PRESETS.find(x => x.id === p.dataset.thPreset); draft = { ...draft, preset: pr.id, colors: { ...pr.colors }, bgStyle: draft.bgStyle === 'imagem' && currentImage() ? 'imagem' : pr.bgStyle }; return rerender(); }
    const s = e.target.closest('[data-th]');
    if (s) { draft[s.dataset.th] = s.dataset.v; return rerender(); }
    const a = e.target.closest('[data-th-act]'); if (!a) return;
    const act = a.dataset.thAct;
    if (act === 'save') {
      try { localStorage.setItem(KEY, JSON.stringify(draft)); if (draftImage !== null) { if (draftImage) localStorage.setItem(IMG, draftImage); else localStorage.removeItem(IMG); } }
      catch (err) { return toast('Não coube no aparelho. Tente uma foto menor.'); }
      draftImage = null; toast('Aparência salva!'); return rerender();
    }
    if (act === 'undo') { draft = load(); draftImage = null; return rerender(); }
    if (act === 'default') { draft = DEFAULT(); draftImage = ''; return rerender(); }
    if (act === 'img-del') { draftImage = ''; if (draft.bgStyle === 'imagem') draft.bgStyle = 'liso'; return rerender(); }
  });
  document.addEventListener('input', e => {
    if (!panelOpen()) return; const t = e.target;
    if (t.dataset.thColor) setColor(t.dataset.thColor, t.value);
    else if (t.dataset.thHex) { const h = hex(t.value); if (h) setColor(t.dataset.thHex, h, true); }
    else if (t.dataset.thRange) { draft[t.dataset.thRange] = Number(t.value); apply(); refreshBar(); }
  });
  document.addEventListener('change', async e => {
    const t = e.target; if (!t.matches || !t.matches('[data-th-file]') || !t.files[0]) return;
    try { draftImage = await shrinkImage(t.files[0]); draft.bgStyle = 'imagem'; rerender(); } catch (err) { toast(err.message); }
  });

  // Quando a aparência muda em outro aparelho (sincronização), aplica aqui também.
  window.addEventListener('storage', e => { if (e.key === KEY || e.key === IMG) apply(); });

  window.CamomilaTheme = { apply, renderPanel, presets: PRESETS };
  apply();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => apply());
})();
