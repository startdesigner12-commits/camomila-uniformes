/* Atualizações automáticas.
   O app procura versão nova na cópia publicada na internet (START_CONFIG.UPDATE_URL ou APP_URL),
   baixa sozinho em segundo plano e troca de versão sozinho quando ninguém está no meio de um cadastro
   (nenhuma janela aberta e nenhum campo sendo digitado). Depois mostra "App atualizado".
   Verifica ao abrir, a cada 2 minutos e quando a janela volta ao foco; mostra um aviso no canto inferior direito. Ninguém precisa baixar instalador de novo. */
(() => {
  'use strict';
  const CURRENT='1.16.26';
  const PREFIX = 'camomila-app-', META = 'camomila-meta';
  // De onde vêm as atualizações: no PC (servidor local do instalador) busca na versão publicada; online, no próprio site.
  const CFG = window.START_CONFIG || {};
  const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const SRC = (() => { const u = (CFG.UPDATE_URL || CFG.APP_URL || '').trim(); return LOCAL && /^https:\/\//.test(u) ? u.replace(/\/?$/, '/') : ''; })();
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  const fmtBytes = n => Math.max(0.01, n / 1048576).toFixed(2).replace('.', ',') + ' MB';
  const fmtSpeed = bps => bps >= 1048576 ? (bps / 1048576).toFixed(1).replace('.', ',') + ' MB/s' : Math.round(bps / 1024) + ' KB/s';
  const fmtTime = s => !isFinite(s) ? 'calculando…' : s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
  // Só a versão publicada (com service worker) consegue trocar de versão sozinha.
  const canStage = () => 'caches' in window && 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;

  // Estado compartilhado entre o aviso do topo e a tela de Configurações.
  const st = { latest: null, phase: 'idle', received: 0, total: 0, speed: 0, eta: Infinity, error: '', hidden: false };
  const views = new Set();
  function paint() { views.forEach(fn => { try { fn(); } catch (_) {} }); }

  async function stagedVersion() { try { const r = await (await caches.open(META)).match('staged'); return r ? await r.text() : ''; } catch { return ''; } }

  async function check() {
    let got = null;
    for (const base of SRC ? [SRC, ''] : ['']) {
      try { const r = await fetch(base + 'version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); const j = await r.json(); if (!got || newer(j.version, got.version)) { got = j; got._base = base; } } catch (_) {}
      if (got && newer(got.version, CURRENT)) break;
    }
    if (!got) { paint(); return null; }
    st.latest = got;
    if (st.latest && newer(st.latest.version, CURRENT)) {
      if (st.phase === 'idle' || st.phase === 'none') st.phase = (canStage() && (await stagedVersion()) === st.latest.version && await caches.has(PREFIX + st.latest.version)) ? 'ready' : 'available';
    } else st.phase = 'none';
    paint();
    autoFlow();
    return st.latest;
  }
  // Fluxo automático: baixa sozinho e aplica quando for seguro.
  let applyTimer = null;
  function busy() { const a = document.activeElement; return !!document.querySelector('.modal, .preview') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('#page-config, .modal, form')); }
  async function autoFlow() {
    if (!canStage()) return; // sem service worker ainda (primeira abertura): espera a próxima verificação
    if (st.phase === 'available' && !st.error) await download();
    // Baixou: mostra o aviso no canto e espera a pessoa clicar em "Atualizar agora".
    if (st.phase === 'ready') { st.hidden = false; paint(); }
  }

  async function download() {
    const info = st.latest; if (!info || st.phase === 'downloading') return;
    if (!canStage()) { st.phase = 'ready'; paint(); return; } // sem service worker: atualizar = recarregar
    st.phase = 'downloading'; st.error = ''; st.received = 0; st.total = info.bytes || info.files.reduce((a, f) => a + f.size, 0); st.speed = 0; st.eta = Infinity; paint();
    const cacheName = PREFIX + info.version;
    try {
      await caches.delete(cacheName);
      const cache = await caches.open(cacheName);
      const t0 = performance.now(); let lastPaint = 0;
      const samples = [];
      for (const f of info.files) {
        const res = await fetch(`${info._base || ''}${f.path}?cm-update=${encodeURIComponent(info.version)}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`Falha ao baixar ${f.path} (${res.status})`);
        const reader = res.body.getReader(), chunks = [];
        for (;;) {
          const { done, value } = await reader.read(); if (done) break;
          chunks.push(value); st.received += value.length;
          const now = performance.now(); samples.push([now, st.received]); while (samples.length > 2 && now - samples[0][0] > 3000) samples.shift();
          const [ts, bs] = samples[0]; const dt = (now - ts) / 1000;
          st.speed = dt > 0.2 ? (st.received - bs) / dt : st.received / Math.max(0.001, (now - t0) / 1000);
          st.eta = st.speed > 0 ? (st.total - st.received) / st.speed : Infinity;
          if (now - lastPaint > 120) { lastPaint = now; paint(); }
        }
        const type = res.headers.get('Content-Type') || 'application/octet-stream';
        await cache.put(new Request(f.path), new Response(new Blob(chunks, { type }), { headers: { 'Content-Type': type } }));
      }
      await (await caches.open(META)).put('staged', new Response(info.version));
      st.received = st.total; st.phase = 'ready'; st.hidden = false; paint();
    } catch (e) {
      console.error('Atualização:', e);
      st.phase = 'available'; st.error = navigator.onLine === false ? 'A internet caiu durante o download. Tente de novo.' : 'Não foi possível baixar a atualização. Tente de novo.'; paint();
    }
  }

  async function apply() {
    const v = st.latest && st.latest.version;
    if (v && canStage()) {
      const ok = await new Promise(resolve => {
        const ch = new MessageChannel(); ch.port1.onmessage = e => resolve(!!(e.data && e.data.ok));
        navigator.serviceWorker.controller.postMessage({ type: 'apply', version: v }, [ch.port2]);
        setTimeout(() => resolve(false), 5000);
      });
      if (!ok && !(await applyHere(v))) { st.phase = 'available'; st.error = 'Os arquivos baixados não foram encontrados. Baixe de novo.'; paint(); return; }
    }
    try { sessionStorage.removeItem('cm-splash'); } catch (_) {} // depois de atualizar, a logo anima de novo antes do login
    location.reload();
  }
  // Plano B: troca de versão pela própria página (o service worker lê a versão ativa do mesmo lugar).
  async function applyHere(v) {
    try {
      const name = PREFIX + v; if (!(await caches.has(name))) return false;
      const cache = await caches.open(name), base = (st.latest && st.latest._base) || '';
      for (const p of ['index.html', 'sw.js']) if (!(await cache.match(p))) { const r = await fetch(`${base}${p}?cm-update=${encodeURIComponent(v)}`, { cache: 'no-store' }); if (r.ok) await cache.put(new Request(p), new Response(await r.blob(), { headers: { 'Content-Type': r.headers.get('Content-Type') || 'text/html' } })); }
      const idx = await cache.match('index.html'); if (!idx) return false;
      await cache.put(new Request('./'), idx.clone());
      await (await caches.open(META)).put('active', new Response(name));
      for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== name) await caches.delete(k);
      return true;
    } catch (e) { console.error('Atualização (plano B):', e); return false; }
  }
  async function now() { if (st.phase === 'available') { st.error = ''; await download(); } if (st.phase === 'ready') { try { sessionStorage.setItem('cm-updated-to', st.latest.version); } catch (_) {} apply(); } }
  function later() { st.hidden = true; paint(); setTimeout(() => { st.hidden = false; paint(); }, 30 * 60 * 1000); } // volta em 30 min

  // ---- Desenho (o mesmo bloco serve para o aviso do topo e para Configurações) ----
  function block(compact) {
    const info = st.latest, v = info ? esc(info.version) : '', size = info ? fmtBytes(info.bytes || 0) : '';
    if (st.phase === 'available') return `<div class="upd-row"><div><b>Nova versão ${v} disponível</b> <span class="muted">· ${size}</span>${info.notes ? `<small>${esc(info.notes)}</small>` : ''}${st.error ? `<small class="upd-err">${esc(st.error)}</small>` : ''}</div><div class="actions">${compact ? '<button class="small ghost" data-upd="later">Mais tarde</button>' : ''}<button class="small primary" data-upd="download">Baixar (${size})</button></div></div>`;
    if (st.phase === 'downloading') {
      const pct = st.total ? Math.min(100, st.received / st.total * 100) : 0;
      return `<div class="upd-row" style="display:block"><div class="upd-top"><b>Baixando a versão ${v}…</b><b>${pct.toFixed(0)}%</b></div><div class="upd-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct.toFixed(0)}"><div style="width:${pct.toFixed(1)}%"></div></div><div class="upd-meta"><span>${fmtBytes(st.received)} de ${fmtBytes(st.total)}</span><span>Velocidade: ${st.speed ? fmtSpeed(st.speed) : '…'}</span><span>Falta: ${fmtTime(st.eta)}</span></div></div>`;
    }
    if (st.phase === 'ready') return `<div class="upd-row"><div><b>✓ Atualização ${v} baixada</b><small>Pronta para instalar. Salve o que estiver fazendo antes de atualizar.</small></div><div class="actions">${compact ? '<button class="small ghost" data-upd="later">Mais tarde</button>' : ''}<button class="small primary" data-upd="apply">Atualizar agora</button></div></div>`;
    return '';
  }
  function bind(el) {
    el.querySelectorAll('[data-upd]').forEach(b => b.onclick = () => ({ download, apply, later, check, now })[b.dataset.upd]());
  }
  function paintBanner() {
    const banner = document.getElementById('updateBanner'); if (!banner) return;
    const html = '';  // atualização silenciosa: nada de aviso no topo
    banner.classList.toggle('hidden', !html);
    banner.innerHTML = html; bind(banner);
  }
  views.add(paintBanner);

  // Aviso no canto inferior direito sempre que tiver versão nova.
  function paintPop() {
    let pop = document.getElementById('updPop');
    const on = !st.hidden && st.latest && ['available', 'downloading', 'ready'].includes(st.phase);
    if (!on) { if (pop) pop.remove(); return; }
    if (!pop) { pop = document.createElement('div'); pop.id = 'updPop'; pop.setAttribute('role', 'status'); document.body.append(pop); }
    const v = esc(st.latest.version), pct = st.total ? Math.min(100, st.received / st.total * 100) : 0;
    pop.innerHTML = `<button class="x" data-upd="later" aria-label="Fechar">×</button><div class="ic">⟳</div><div class="tx"><b>Atualização ${v} disponível</b>
      ${st.phase === 'downloading' ? `<small>Baixando… ${pct.toFixed(0)}%</small><div class="upd-bar"><div style="width:${pct.toFixed(1)}%"></div></div>` : `<small>${esc(st.latest.notes || 'Novidades no app.')}</small>`}
      ${st.error ? `<small class="upd-err">${esc(st.error)}</small>` : ''}
      ${st.phase === 'ready' ? '<small>Já baixada. Clique para atualizar (leva 2 segundos).</small>' : ''}${st.phase !== 'downloading' ? '<button class="primary small" data-upd="now">Atualizar agora</button>' : ''}</div>`;
    bind(pop);
  }
  views.add(paintPop);

  function renderPanel(el) {
    const draw = () => {
      if (!el.isConnected) { views.delete(draw); return; }
      const info = st.latest;
      el.innerHTML = `<p>Versão instalada neste aparelho: <b>${CURRENT}</b>${info ? ` · versão publicada: <b>${esc(info.version)}</b>` : ''}</p>
        ${st.phase === 'none' ? '<div class="notice">Você está na versão mais nova.</div>' : block(false)}
        <p class="hint">O app se atualiza sozinho: baixa a versão nova em segundo plano e troca quando ninguém está no meio de um cadastro.</p>
        ${!canStage() && st.phase !== 'none' ? '<p class="hint">Nesta cópia de teste a atualização acontece ao recarregar a página.</p>' : ''}
        <div class="actions" style="margin-top:10px"><button data-upd="check">Verificar atualização</button></div>
        <div class="list" style="margin-top:12px">${info && info.releases ? info.releases.slice(0, 5).map(r => `<div class="row" style="display:block"><b>${esc(r.version)}</b> <small style="display:inline">${esc(r.date || '')}</small><ul style="margin:6px 0 0;padding-left:18px">${(r.changes || []).map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>`).join('') : ''}</div>`;
      bind(el);
    };
    views.add(draw); draw(); check();
  }

  document.addEventListener('DOMContentLoaded', () => {
    const v = document.getElementById('appVersion'); if (v) v.textContent = CURRENT;
    let done = ''; try { done = sessionStorage.getItem('cm-updated-to') || ''; sessionStorage.removeItem('cm-updated-to'); } catch (_) {}
    if (done && done === CURRENT) setTimeout(() => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = `✓ App atualizado para a versão ${CURRENT}`; document.body.append(t); setTimeout(() => t.remove(), 4500); }, 1200);
  });
  check(); // já procura na abertura, antes mesmo do login
  setInterval(() => { if (st.phase !== 'downloading') check(); }, 2 * 60 * 1000);
  window.addEventListener('focus', () => { if (st.phase !== 'downloading') check(); });
  window.addEventListener('online', () => check());
  window.CamomilaUpdates = { check, download, apply, renderPanel, version: CURRENT, state: st };
})();
