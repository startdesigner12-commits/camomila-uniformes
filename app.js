/* CAMOMILA UNIFORMES — telas do app. Base: START DESIGN (área Camisetas), sem a área de design. */
(() => {
  'use strict';
  const C = window.CamomilaCore, app = window.APP_CONFIG, D = app.defaults;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => C.nowParts().date;
  const monthOf = d => d.slice(0, 7);
  const digits = s => String(s || '').replace(/\D/g, '');

  // ======================= Dados =======================
  const K = { clients: 'cm-clients', products: 'cm-products', services: 'cm-services', stages: 'cm-stages', quotes: 'cm-quotes', os: 'cm-os', orders: 'cm-orders', jobs: 'cm-jobs',
    payments: 'cm-payments', costCats: 'cm-cost-categories', costs: 'cm-costs', reminders: 'cm-reminders', settings: 'cm-settings', company: 'cm-company', trash: 'cm-trash' };
  const SETTINGS = () => ({ dueDays: D.dueDays, jobDueDays: D.dueDays, quoteValidity: D.quoteValidity, pendingDays: D.pendingDays, notifyTime: D.notifyTime, holidays: [] });
  const DEFAULTS = {
    products: () => D.products.map((name, i) => ({ id: 'prod-' + (i + 1), name, active: true })),
    services: () => D.services.map((s, i) => ({ id: 'svc-' + (C.slug(s.name) || i), name: s.name, price: s.price || 0, active: s.active !== false })),
    stages: () => D.stages.map(name => ({ id: 'stg-' + C.slug(name), name })),
    costCats: () => D.costCategories.map((name, i) => ({ id: 'cat-' + (i + 1), name })),
  };
  function get(name) {
    const raw = window.CamomImgs ? window.CamomImgs.unpack(localStorage.getItem(K[name])) : localStorage.getItem(K[name]);
    if (name === 'settings') { let v = {}; try { v = JSON.parse(raw || '{}') || {}; } catch (_) {} return { ...SETTINGS(), ...v }; }
    if (name === 'company') { let v = {}; try { v = JSON.parse(raw || '{}') || {}; } catch (_) {} return { name: app.name, phone: '', instagram: '', address: '', doc: '', ...v }; }
    if (raw == null) return DEFAULTS[name] ? DEFAULTS[name]() : [];
    try { const v = JSON.parse(raw); return Array.isArray(v) ? v : (DEFAULTS[name] ? DEFAULTS[name]() : []); } catch (_) { return DEFAULTS[name] ? DEFAULTS[name]() : []; }
  }
  const put = (name, value) => localStorage.setItem(K[name], JSON.stringify(value));
  // Quem fez: orçamento, pedido e OS novos levam o nome de quem estava logado ("Feito por Isabela").
  const AUTHORED = ['quotes', 'orders', 'os'];
  function meName() { const se = window.MM_SESSION || {}; const n = (se.fullName || se.username || '').trim(); return n ? n.split(/\s+/)[0].replace(/^./, c => c.toUpperCase()) : ''; }
  function upsert(name, item) {
    const list = get(name), i = list.findIndex(x => x.id === item.id);
    if (AUTHORED.includes(name)) {
      const se = window.MM_SESSION || {};
      if (i < 0) { item.createdBy = meName(); item.createdByUser = se.username || ''; }
      else if (!item.createdBy && list[i].createdBy) { item.createdBy = list[i].createdBy; item.createdByUser = list[i].createdByUser; }
    }
    if (i >= 0) list[i] = item; else list.unshift(item); put(name, list); return item;
  }
  const byLine = x => x && x.createdBy ? `<small class="by">Feito por <b>${esc(x.createdBy)}</b></small>` : '';
  // Lixeira: tudo que é excluído fica guardado 30 dias e pode voltar com um clique
  const TRASHABLE = { orders: 'Pedido', os: 'Ordem de serviço', quotes: 'Orçamento', clients: 'Cliente', payments: 'Pagamento', costs: 'Custo', reminders: 'Lembrete' };
  function toTrash(name, items) {
    if (!TRASHABLE[name] || !items.length) return;
    const se = window.MM_SESSION || {}, now = Date.now(), keep = 30 * 86400000;
    const t = get('trash').filter(x => x.kind === 'quotes' || now - Date.parse(x.deletedAt || 0) < keep); // orçamento na lixeira nunca vence
    items.forEach(item => t.unshift({ id: C.uid('tr'), kind: name, item, deletedAt: new Date().toISOString(), deletedBy: meName() || se.username || '' }));
    put('trash', t.slice(0, 500));
  }
  function removeById(name, id) { const list = get(name), gone = list.filter(x => x.id === id); toTrash(name, gone); put(name, list.filter(x => x.id !== id)); }
  function removeWhere(name, fn) { const list = get(name), gone = list.filter(fn); if (!gone.length) return; toTrash(name, gone); put(name, list.filter(x => !fn(x))); }
  function restoreTrash(tid) {
    const t = get('trash'), e = t.find(x => x.id === tid); if (!e) return null;
    const list = get(e.kind); if (!list.some(x => x.id === e.item.id)) { if (['orders', 'quotes', 'os'].includes(e.kind)) e.item.number = C.nextNumber(list); list.unshift(e.item); put(e.kind, list); }
    put('trash', t.filter(x => x.id !== tid)); return e;
  }
  function trashLabel(e) {
    const x = e.item || {}, cn = x.clientId ? clientName(x.clientId) : '';
    if (e.kind === 'orders') return `Pedido #${x.number}${cn ? ' · ' + cn : ''}`;
    if (e.kind === 'os') return `OS ${osNum(x.number)}${cn ? ' · ' + cn : ''}`;
    if (e.kind === 'quotes') return `Orçamento #${x.number}${cn ? ' · ' + cn : ''}${x.title ? ' · ' + x.title : ''}`;
    if (e.kind === 'clients') return `Cliente ${x.name || ''}`;
    if (e.kind === 'payments') return `Pagamento ${C.brl(x.amount || x.value || 0)}${cn ? ' · ' + cn : ''}`;
    if (e.kind === 'costs') return `Custo ${x.desc || x.name || ''} ${C.brl(x.amount || x.value || 0)}`;
    return TRASHABLE[e.kind] || e.kind;
  }
  const find = (name, id) => get(name).find(x => x.id === id);
  function state() { return { clients: get('clients'), services: get('services'), stages: get('stages'), orders: get('orders'), jobs: get('jobs'), payments: get('payments'), costCategories: get('costCats'), costs: get('costs'), reminders: get('reminders') }; }
  // Cada cliente pertence a uma área. Clientes antigos sem área: deduz pelo uso.
  function clientAreas(c, orders, jobs) {
    if (c.area) return [c.area];
    const inO = orders.some(o => o.clientId === c.id), inJ = jobs.some(j => j.clientId === c.id);
    return inO && inJ ? ['producao', 'terceirizacao'] : inJ ? ['terceirizacao'] : ['producao'];
  }
  function clientsOf(area) { const o = get('orders'), j = get('jobs'); return get('clients').filter(c => clientAreas(c, o, j).includes(area)); }
  const areaSt = (area = ui.area) => C.areaState(state(), area);
  const AREA = { producao: { label: 'Produção própria', short: 'Produção', ico: '✂' }, terceirizacao: { label: 'Terceirização', short: 'Terceirização', ico: '⇄' } };
  const clientName = id => (find('clients', id) || {}).name || ((get('trash').find(t => t.kind === 'clients' && t.item && t.item.id === id) || {}).item || {}).name || 'Cliente removido';
  const holidays = () => get('settings').holidays || [];

  // ======================= Interface básica =======================
  // Duas áreas totalmente separadas (como Designer e Camisetas na START). Configurações é comum às duas.
  const tabOn = id => (app.tabs || {})[id] !== false;
  const AREA_PAGES = {
    producao: [{ id: 'inicio', ico: '⌂', label: 'Início' }, { id: 'producao', ico: '✂', label: 'Pedidos' }, { id: 'orcamentos', ico: '✎', label: 'Orçamentos' }, { id: 'os', ico: '▤', label: 'Ordens de serviço' }, { id: 'magic', ico: '✦', label: 'Camom Magic' }],
    terceirizacao: [{ id: 'inicio', ico: '⌂', label: 'Início' }, { id: 'terceirizacao', ico: '⇄', label: 'Serviços' }],
  };
  const SHARED_AREA_PAGES = [{ id: 'clientes', ico: '☺', label: 'Clientes' }, { id: 'custos', ico: '↘', label: 'Custos' }, { id: 'financeiro', ico: '$', label: 'Financeiro' },
    { id: 'relatorios', ico: '▥', label: 'Relatórios' }, { id: 'agenda', ico: '◷', label: 'Agenda' }];
  const GLOBAL_PAGES = [{ id: 'config', ico: '⚙', label: 'Configurações' }];
  const areasOn = C.AREAS.filter(a => tabOn(a));
  const pagesOf = area => AREA_PAGES[area].concat(SHARED_AREA_PAGES).filter(p => tabOn(p.id));
  const allPages = area => pagesOf(area).concat(GLOBAL_PAGES.filter(p => tabOn(p.id)));
  let savedArea = 'producao'; try { savedArea = localStorage.getItem('cm-local-area') || 'producao'; } catch (_) {}
  const ui = { area: areasOn.includes(savedArea) ? savedArea : (areasOn[0] || 'producao'), page: 'inicio', prodTab: 'quadro', finTab: 'entradas', cfgTab: 'empresa', month: '', rep: { mode: 'month', from: '', to: '' }, search: {} };

  let toastTimer; function toast(text) { document.querySelectorAll('.toast').forEach(x => x.remove()); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text; document.body.append(t); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), 3200); }
  function confirmBox(text, okLabel = 'Excluir', html = false) {
    return new Promise(resolve => {
      const m = modal({ title: 'Confirmar', body: `<p>${html ? text : esc(text)}</p>`, footer: `<button data-x="no">Cancelar</button><button class="danger" data-x="ok">${esc(okLabel)}</button>` });
      m.el.querySelector('[data-x=no]').onclick = () => { m.close(); resolve(false); };
      m.el.querySelector('[data-x=ok]').onclick = () => { m.close(); resolve(true); };
    });
  }

  // ---- Exclusão completa de pedido / OS (os valores do Início, Financeiro e Relatórios são recalculados na hora) ----
  const money = v => C.brl(v);
  function osOfOrder(o) { return (o.osId && find('os', o.osId)) || get('os').find(x => x.orderId === o.id) || null; }
  function askDelete(title, lines, checks) {
    return new Promise(resolve => {
      const m = modal({ title, body: `<p><b>Tem certeza que deseja excluir?</b></p><ul class="del-list">${lines.map(l => `<li>${l}</li>`).join('')}</ul>${checks.map((c, i) => `<label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" data-c="${i}" ${c.on ? 'checked' : ''}> ${c.label}</label>`).join('')}<p class="hint" style="margin-top:10px">Os valores de vendido, recebido, a receber e lucro são recalculados automaticamente. O que for excluído fica <b>30 dias na Lixeira</b> (Configurações › Dados e backup) e pode voltar.</p>`,
        footer: `<button data-x="no">Cancelar</button><button class="danger" data-x="ok">Sim, excluir</button>` });
      m.el.querySelector('[data-x=no]').onclick = () => { m.close(); resolve(null); };
      m.el.querySelector('[data-x=ok]').onclick = () => { const v = checks.map((_, i) => m.el.querySelector(`[data-c="${i}"]`).checked); m.close(); resolve(v); };
    });
  }
  function unlinkQuote(qid, field) { const q = qid && find('quotes', qid); if (!q) return; if (field === 'orderId') { delete q.orderId; if (q.status === 'aprovado') q.status = 'pendente'; } else delete q.osId; q.updatedAt = new Date().toISOString(); upsert('quotes', q); }
  // Pedidos sempre em sequência 1, 2, 3… (sem buraco): o último número = total de pedidos
  // Telefone sem máscara e sem +55: "(45) 9995-0009" e "45 99950009" dão o mesmo código. Curto demais = não compara.
  const phoneKey = ph => { let d = String(ph || '').replace(/\D/g, ''); if (d.length > 11 && d.startsWith('55')) d = d.slice(2); return d.length >= 8 ? d : ''; };
  // Junta clientes repetidos (mesmo telefone): fica o cadastro mais antigo; pedidos, orçamentos, OS, pagamentos etc. passam para ele;
  // os repetidos vão para a Lixeira (dá para desfazer). Sempre escolhe o mesmo cadastro em qualquer aparelho.
  function mergeDuplicateClients() {
    const groups = new Map();
    for (const c of get('clients')) { const k = phoneKey(c.phone); if (k) groups.set(k, (groups.get(k) || []).concat(c)); }
    const remap = new Map(), keepers = [];
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      list.sort((a, b) => (a.createdAt || '9').localeCompare(b.createdAt || '9') || String(a.id).localeCompare(String(b.id)));
      const keep = { ...list[0] };
      for (const d of list.slice(1)) { remap.set(d.id, keep.id); for (const [f, v] of Object.entries(d)) if ((keep[f] === undefined || keep[f] === '' || keep[f] === null) && v !== '' && v != null) keep[f] = v; }
      keepers.push(keep);
    }
    if (!remap.size) return 0;
    for (const name of Object.keys(K)) {
      if (name === 'clients' || name === 'trash' || name === 'settings' || name === 'company') continue;
      const list = get(name); if (!Array.isArray(list)) continue;
      let changed = false; list.forEach(x => { if (x && remap.has(x.clientId)) { x.clientId = remap.get(x.clientId); changed = true; } });
      if (changed) put(name, list);
    }
    keepers.forEach(k => upsert('clients', k));
    for (const id of remap.keys()) removeById('clients', id);
    return remap.size;
  }
  function compactOrderNumbers() { return ['orders', 'quotes', 'os'].reduce((n, k) => n + compactNumbers(k), 0); }
  function compactNumbers(kind) { // pedidos, orçamentos e OS: sempre 1, 2, 3… sem buraco
    const list = get(kind); if (!list.length) return 0;
    const sorted = list.slice().sort((a, b) => (Number(a.number) || 0) - (Number(b.number) || 0) || String(a.date || '').localeCompare(String(b.date || '')) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    let changed = 0;
    sorted.forEach((o, i) => { if (Number(o.number) !== i + 1) { o.number = i + 1; o.updatedAt = new Date().toISOString(); changed++; } });
    if (changed) put(kind, list);
    return changed;
  }
  async function deleteOrder(id) {
    const o = find('orders', id); if (!o) return false;
    const pays = get('payments').filter(p => p.refType === 'order' && p.refId === id), paid = pays.reduce((a, p) => a + Number(p.amount || p.value || 0), 0), os = osOfOrder(o);
    const lines = [`Pedido <b>#${o.number}</b> de <b>${esc(clientName(o.clientId))}</b>`];
    if (pays.length) lines.push(`${pays.length} pagamento(s) desse pedido (${money(paid)})`);
    if (o.quoteId && find('quotes', o.quoteId)) lines.push('O orçamento ligado volta para "pendente" (ele não é apagado)');
    const checks = os ? [{ label: `Excluir também a ordem de serviço <b>${osNum(os.number)}</b>`, on: false }] : [];
    const ans = await askDelete('Excluir pedido', lines, checks); if (!ans) return false;
    removeById('orders', id);
    if (pays.length) removeWhere('payments', p => p.refType === 'order' && p.refId === id);
    if (os) { if (ans[0]) { removeById('os', os.id); if (os.quoteId) unlinkQuote(os.quoteId, 'osId'); } else { const x = find('os', os.id); if (x) { delete x.orderId; upsert('os', x); } } }
    unlinkQuote(o.quoteId, 'orderId');
    compactOrderNumbers();
    toast(`Pedido #${o.number} excluído${os && ans[0] ? ' com a OS' : ''}. Valores recalculados.`);
    return true;
  }
  async function deleteOS(id) {
    const o = find('os', id); if (!o) return false;
    const ord = o.orderId && find('orders', o.orderId);
    const checks = ord ? [{ label: `Excluir também o pedido <b>#${ord.number}</b> e os pagamentos dele`, on: false }] : [];
    const ans = await askDelete('Excluir ordem de serviço', [`Ordem de serviço <b>${osNum(o.number)}</b> de <b>${esc(clientName(o.clientId))}</b>`], checks); if (!ans) return false;
    removeById('os', id); if (o.quoteId) unlinkQuote(o.quoteId, 'osId'); setTimeout(compactOrderNumbers, 0);
    if (ord) { if (ans[0]) { removeById('orders', ord.id); removeWhere('payments', p => p.refType === 'order' && p.refId === ord.id); unlinkQuote(ord.quoteId, 'orderId'); compactOrderNumbers(); } else { const x = find('orders', ord.id); if (x && x.osId === id) { delete x.osId; upsert('orders', x); } } }
    toast(`OS ${osNum(o.number)} excluída${ord && ans[0] ? ' com o pedido' : ''}. Valores recalculados.`);
    return true;
  }

  // ---- Aviso de uso grátis (para todos os usuários) ----
  function trialInfo() {
    const end = (window.APP_CONFIG || {}).trialEnd; if (!end) return null;
    const left = C.daysBetween(today(), end);
    const lead = left >= 1 ? `Você tem <b>${left + 1} dias</b> de uso grátis (contando hoje)` : left === 0 ? '<b>Hoje é o último dia</b> de uso grátis' : '<b>Seu período de uso grátis terminou</b>';
    return { left, html: `${lead}. Procure o <b>ADM CADU</b> para acesso vitalício${left >= 0 ? ' após esse período' : ''}.` };
  }
  function trialBanner() { const t = trialInfo(); return t ? `<div class="trial-banner" role="status"><span aria-hidden="true">⏳</span><div>${t.html}</div></div>` : ''; }
  // Mensagem do dia (1 vez por dia em cada aparelho), definida em app-config.js › dailyCheer
  const CHEERS = ['Hoje é dia de fazer acontecer! ✨'];
  function dailyCheer() {
    const c = (window.APP_CONFIG || {}).dailyCheer, se = window.MM_SESSION || {};
    const u = String(se.username || '').toLowerCase();
    if (!c || !c.text || !u) return false;
    const dayText = c.days && c.days[today()]; // mensagem especial de um dia (aparece no lugar da frase de sempre)
    if (Array.isArray(c.to) ? !c.to.map(x => String(x).toLowerCase()).includes(u) : c.to === 'admin' ? se.role !== 'admin' : c.to !== '*') return false;
    // 1 vez por dia para a pessoa, juntando PC e celular (a marca sincroniza pela nuvem)
    const d = today(), key = 'cm-cheer-' + u; try { if (localStorage.getItem(key) === d) return false; localStorage.setItem(key, d); } catch (_) {}
    const name = String(se.fullName || '').split(' ')[0], extra = CHEERS[Number(d.replace(/-/g, '')) % CHEERS.length];
    const FUN = ['P.S.: o Cadu trabalha até de madrugada pra esse app ficar lindo pra você ☕💻😅'];
    const fun = (window.APP_CONFIG || {}).trialEnd ? FUN[Number(d.replace(/-/g, '')) % FUN.length] : '';
    const m = modal({ title: '💛 Bom dia' + (name ? ', ' + esc(name) : '') + '!', body: `<div style="text-align:center;padding:8px 0 4px"><div style="font-size:42px;line-height:1">🌼</div><p style="font-size:22px;font-weight:800;letter-spacing:.5px;margin:12px 0 8px">${esc(dayText || c.text)}</p><p class="muted" style="font-size:15px;margin:0">${extra}</p>${fun ? `<p style="font-size:14px;margin:14px 0 0;padding:10px 12px;border-radius:12px;background:#fff4d6;color:#4a3500">${fun}</p>` : ''}</div>`, footer: '<button class="primary" data-x="ok">Bora! 💪</button>' });
    m.el.querySelector('[data-x=ok]').onclick = () => { m.close(); setTimeout(trialPopup, 300); };
    return true;
  }
  function trialPopup() {
    const t = trialInfo(); if (!t) return;
    try { if (sessionStorage.getItem('cm-trial-seen') === today()) return; sessionStorage.setItem('cm-trial-seen', today()); } catch (_) {}
    const m = modal({ title: '⏳ Uso grátis', body: `<p style="font-size:16px;line-height:1.6">${t.html}</p>`, footer: '<button class="primary" data-x="ok">Entendi</button>' });
    m.el.querySelector('[data-x=ok]').onclick = () => m.close();
  }
  const stack = [];
  // ---- Rascunho automático dos formulários (pedido, orçamento, OS) ----
  // Guarda tudo o que foi digitado só neste aparelho ("cm-local-"). Fechou sem salvar? Ao abrir de novo, volta tudo.
  const DRAFT = k => 'cm-local-draft-' + k;
  function snapForm(form) {
    const clone = form.cloneNode(true), src = form.querySelectorAll('input,textarea,select'), dst = clone.querySelectorAll('input,textarea,select');
    src.forEach((x, i) => { const d = dst[i]; if (!d) return;
      if (x.tagName === 'TEXTAREA') d.textContent = x.value;
      else if (x.tagName === 'SELECT') [...d.options].forEach((o, j) => { if (x.options[j] && x.options[j].selected) o.setAttribute('selected', ''); else o.removeAttribute('selected'); });
      else if (x.type === 'checkbox' || x.type === 'radio') { if (x.checked) d.setAttribute('checked', ''); else d.removeAttribute('checked'); }
      else if (x.type !== 'file') d.setAttribute('value', x.value); });
    return clone.innerHTML;
  }
  const hhmm = iso => { try { const d = new Date(iso); return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch (_) { return ''; } };
  function modal({ title, body, footer = '', wide = false, draft = null, reopen = null }) {
    const el = document.createElement('div'); el.className = 'modal';
    el.innerHTML = `<div class="box ${wide ? 'wide' : ''}" role="dialog" aria-modal="true"><header><h2>${esc(title)}</h2><button type="button" class="ghost" data-x="close" aria-label="Fechar">✕</button></header><div class="body">${body}</div>${footer ? `<footer>${footer}</footer>` : ''}</div>`;
    $('modals').append(el);
    // Rascunho: recupera o que ficou de antes e vai guardando a cada mudança.
    let dirty = false, draftOff = !draft, draftTimer = null;
    const form = () => el.querySelector('.body form');
    const saveDraft = () => { if (draftOff || !dirty || !form()) return; try { localStorage.setItem(DRAFT(draft), JSON.stringify({ html: snapForm(form()), at: new Date().toISOString() })); } catch (_) { /* sem espaço: segue sem rascunho */ } };
    const clearDraft = () => { draftOff = true; clearTimeout(draftTimer); try { if (draft) localStorage.removeItem(DRAFT(draft)); } catch (_) {} };
    if (draft) {
      let saved = null; try { saved = JSON.parse((window.CamomImgs ? window.CamomImgs.unpack(localStorage.getItem(DRAFT(draft))) : localStorage.getItem(DRAFT(draft))) || 'null'); } catch (_) {}
      if (saved && saved.html && form()) {
        form().innerHTML = saved.html; dirty = true;
        el.querySelector('.body').insertAdjacentHTML('afterbegin', `<div class="draft-note"><span>📝 <b>Rascunho recuperado</b> · do que você estava preenchendo em ${esc(hhmm(saved.at))}</span><button type="button" class="small" data-draft-discard>Descartar rascunho</button></div>`);
        el.querySelector('[data-draft-discard]').onclick = () => { clearDraft(); close(); if (reopen) reopen(); else toast('Rascunho descartado.'); };
      }
      const mark = () => { dirty = true; clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 500); };
      el.addEventListener('input', mark); el.addEventListener('change', mark);
      el.addEventListener('click', e => { if (e.target.closest('.body [data-x]')) setTimeout(mark, 50); });
    }
    const close = () => { clearTimeout(draftTimer); saveDraft(); el.remove(); const i = stack.indexOf(close); if (i >= 0) stack.splice(i, 1); };
    stack.push(close);
    el.querySelector('[data-x=close]').onclick = close;
    el.addEventListener('mousedown', e => { if (e.target === el) close(); });
    const first = el.querySelector('.body input:not([type=hidden]),.body select'); if (first && window.innerWidth > 700) setTimeout(() => first.focus(), 30);
    return { el, close, clearDraft, q: s => el.querySelector(s), qa: s => [...el.querySelectorAll(s)] };
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length && !document.querySelector('.preview')) stack[stack.length - 1](); });

  const pill = (status) => `<span class="pill ${status}">${C.paymentLabel[status]}</span>`;
  function dueTag(due, done) {
    if (done) return '<span class="pill pago">Entregue</span>';
    if (!due) return '<span class="pill">Sem prazo</span>';
    const t = today();
    if (due < t) return `<span class="pill late">Atrasado · ${C.brShort(due)}</span>`;
    if (due === t) return '<span class="pill today">Hoje</span>';
    return `<span class="pill">${C.brShort(due)}</span>`;
  }
  // WhatsApp: abre no aplicativo do Windows (whatsapp://) ou no WhatsApp Web (wa.me). Escolha por aparelho, em Configurações › Minha conta.
  const waMode = () => { try { return localStorage.getItem('cm-local-wa-mode') || 'app'; } catch (_) { return 'app'; } };
  const waLink = (phone, text = '') => { let d = digits(phone); if (!d) return ''; if (d.length <= 11) d = '55' + d; const t = text ? encodeURIComponent(text) : '';
    return waMode() === 'app' ? `whatsapp://send?phone=${d}${t ? '&text=' + t : ''}` : `https://wa.me/${d}${t ? '?text=' + t : ''}`; };
  function maskPhone(v) { const d = digits(v).slice(0, 11); if (d.length <= 2) return d; if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`; if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`; return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`; }
  document.addEventListener('input', e => { if (e.target.matches('input[data-phone]')) e.target.value = maskPhone(e.target.value); });

  // ======================= Navegação =======================
  const switchHtml = () => areasOn.length > 1 ? areasOn.map(a => `<button data-area="${a}" class="area-${a} ${ui.area === a ? 'selected' : ''}" title="${AREA[a].label}"><span class="sw-ico">${AREA[a].ico}</span>${AREA[a].short.toUpperCase()}</button>`).join('') : '';
  function applyAreaColor() {
    document.body.dataset.currentArea = ui.area;
    if (window.CamomilaTheme) return window.CamomilaTheme.apply(ui.area); // cores escolhidas em Configurações › Aparência
    const c = app.colors || {}, terc = ui.area === 'terceirizacao';
    const color = terc ? (c.accentTerceirizacao || c.accent) : c.accent, text = terc ? (c.accentTextTerceirizacao || c.accentText) : c.accentText;
    if (color) document.documentElement.style.setProperty('--accent', color);
    if (text) document.documentElement.style.setProperty('--accent-text', text);
    document.body.dataset.currentArea = ui.area;
  }
  function buildNav() {
    $('areaSwitch').innerHTML = switchHtml(); $('areaSwitchMobile').innerHTML = switchHtml();
    $('areaSwitch').hidden = $('areaSwitchMobile').hidden = areasOn.length < 2;
    $('nav').innerHTML = `<small>${areasOn.length > 1 ? AREA[ui.area].label.toUpperCase() : 'PRODUÇÃO'}</small>` + pagesOf(ui.area).map(p => `<button data-go="${p.id}"><span class="ico">${p.ico}</span>${p.label}</button>`).join('')
      + `<small>GERAL</small>` + GLOBAL_PAGES.filter(p => tabOn(p.id)).map(p => `<button data-go="${p.id}"><span class="ico">${p.ico}</span>${p.label}</button>`).join('') + `<button data-act="logout"><span class="ico">↪</span>Sair</button>`;
    const main = ui.area === 'producao' ? 'producao' : 'terceirizacao';
    const mob = ['inicio', main, 'orcamentos', 'clientes'].map(id => pagesOf(ui.area).find(p => p.id === id)).filter(Boolean);
    $('mobilebar').innerHTML = mob.map(p => `<button data-go="${p.id}"><span>${p.ico}</span>${p.id === 'producao' ? 'Pedidos' : p.id === 'orcamentos' ? 'Orçam.' : p.label}</button>`).join('') + `<button data-act="more"><span>☰</span>Mais</button>`;
  }
  function setArea(area) {
    if (!areasOn.includes(area) || area === ui.area) return;
    ui.area = area; ui.search = {}; try { localStorage.setItem('cm-local-area', area); } catch (_) {}
    applyAreaColor(); buildNav();
    const map = { producao: 'terceirizacao', terceirizacao: 'producao' };
    go(map[ui.page] && ui.page in map ? (area === 'producao' ? 'producao' : 'terceirizacao') : ui.page);
  }
  function go(id) {
    if (id !== 'avisos' && !allPages(ui.area).some(p => p.id === id)) id = 'inicio';
    ui.page = id; try { localStorage.setItem('cm-local-page', id); } catch (_) {}
    document.querySelectorAll('.page').forEach(s => s.classList.toggle('hidden', s.id !== 'page-' + id));
    document.querySelectorAll('[data-go]').forEach(b => b.classList.toggle('active', b.dataset.go === id));
    const global = id === 'avisos' || id === 'config';
    $('pageTitle').innerHTML = global ? (id === 'avisos' ? 'Avisos' : 'Configurações') : `${areasOn.length > 1 ? `<span class="accent area-name">${esc(AREA[ui.area].label)} · </span>` : ''}${esc(allPages(ui.area).find(p => p.id === id).label)}`;
    render(); window.scrollTo(0, 0);
  }
  function openMore() {
    const el = document.createElement('div'); el.className = 'sheet';
    const shown = ['inicio', ui.area === 'producao' ? 'producao' : 'terceirizacao', 'orcamentos', 'clientes'];
    const extra = allPages(ui.area).filter(p => !shown.includes(p.id));
    el.innerHTML = `<div class="inner">${extra.map(p => `<button data-go="${p.id}"><span>${p.ico}</span>${p.label}</button>`).join('')}<button data-go="avisos"><span>🔔</span>Avisos</button><button data-act="logout"><span>↪</span>Sair</button></div>`;
    el.addEventListener('click', e => { if (e.target === el || e.target.closest('button')) setTimeout(() => el.remove(), 0); });
    document.body.append(el);
  }

  function render() {
    if (boardDnD && boardDnD.dragId) { if (Date.now() - boardDnD.last < 15000) { boardDnD.pending = true; return; } boardDnD.dragId = null; } // não redesenha no meio do arrasto (as guias sumiam); trava de segurança de 15 s
    applyAreaColor();
    const t = today();
    $('sideToday').textContent = new Date(t + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
    const n = currentAlerts().length; $('bellCount').hidden = !n; $('bellCount').textContent = n;
    const fn = { inicio: renderHome, producao: renderProducao, orcamentos: renderQuotesPage, os: renderOS, terceirizacao: renderJobs, clientes: renderClients, custos: renderCosts, financeiro: renderFinance, relatorios: renderReports, magic: el => window.CamomMagic && window.CamomMagic.render(el), agenda: renderAgenda, avisos: renderAlerts, config: renderConfig }[ui.page];
    if (fn) fn($('page-' + ui.page));
  }
  window.camomilaRender = () => { if (!document.querySelector('.modal')) render(); else { const n = currentAlerts().length; $('bellCount').hidden = !n; $('bellCount').textContent = n; } };
  const currentAlerts = (area) => { const all = C.alertsByArea(state(), C.nowParts(), get('settings')); return area ? all.filter(a => a.area === area) : all; };
  window.mmCurrentAlerts = currentAlerts;
  window.mmState = state;

  // ======================= Início =======================
  function renderHome(el) {
    const prod = ui.area === 'producao', s = areaSt(), t = today(), { from, to } = C.period('month', t), rep = C.report(s, from, to);
    const open = prod ? s.orders.filter(o => !C.orderDone(o)).map(o => ({ type: 'order', doc: o, due: o.due, pieces: C.piecesOf(o.items), what: 'Pedido #' + o.number }))
      : s.jobs.filter(j => !C.jobDone(j)).map(j => ({ type: 'job', doc: j, due: j.due, pieces: C.piecesOf(j.lines), what: 'Serviço #' + j.number + ' · ' + (j.lines || []).map(l => l.name).join(' + ') }));
    const pieces = open.reduce((a, x) => a + x.pieces, 0);
    const late = open.filter(x => x.due && x.due < t), dueToday = open.filter(x => x.due === t);
    const owed = C.receivables(s).reduce((a, r) => a + r.owed, 0);
    const upcoming = open.filter(x => x.due).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 8);
    const alerts = currentAlerts(ui.area).slice(0, 6);
    const who0 = (window.MM_SESSION || {}).fullName || app.shortName, who = who0.charAt(0).toUpperCase() + who0.slice(1);
    const quick = prod
      ? `<button class="primary" data-act="quote-new">＋ Orçamento</button><button data-act="order-new">＋ Pedido</button>`
      : `<button class="primary" data-act="job-new">＋ Lançar serviço</button>`;
    const sess = window.MM_SESSION || {};
    const askEmail = !sess.local && !sess.offline && !sess.recoveryEmail ? `<div class="notice" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span>Cadastre seu e-mail para conseguir recuperar o PIN se esquecer.</span><button class="small primary" data-act="cfg-tab" data-tab="conta">Cadastrar e-mail</button></div>` : '';
    el.innerHTML = `${trialBanner()}${askEmail}<div class="heading"><div><h1>Olá, ${esc(who)}!</h1><div class="muted">${prod ? 'Produção própria: clientes do WhatsApp e da loja' : 'Terceirização: serviços que empresas e designers mandam'}</div></div></div>
      <div class="quick">${quick}<button data-act="pay-new">$ Registrar pagamento</button><button data-act="cost-new">↘ Lançar custo</button></div>
      <div class="grid ${prod ? 'g7' : 'g6'}">
        ${prod ? `<button class="metric sold" data-go="relatorios"><span>Vendido no mês</span><b>${C.brl(rep.sold)}</b><small>${rep.soldCount} ${rep.soldCount === 1 ? 'pedido' : 'pedidos'} · falta ${C.brl(rep.soldOpen)}</small></button>` : ''}
        <button class="metric acc" data-go="${prod ? 'producao' : 'terceirizacao'}"><span>Peças em ${prod ? 'produção' : 'aberto'}</span><b>${pieces}</b><small>${open.length} ${prod ? 'pedidos' : 'serviços'}</small></button>
        <button class="metric warn" data-go="avisos"><span>Entregas hoje</span><b>${dueToday.length}</b></button>
        <button class="metric bad" data-go="avisos"><span>Atrasados</span><b>${late.length}</b></button>
        <button class="metric" data-act="fin-tab" data-tab="receber"><span>A receber</span><b>${C.brl(owed)}</b></button>
        <button class="metric ok" data-go="financeiro"><span>Recebido hoje</span><b>${C.brl(C.report(s, t, t).income)}</b><small>no mês: ${C.brl(rep.income)}</small></button>
        <button class="metric" data-go="custos"><span>Saiu no mês</span><b>${C.brl(rep.expense)}</b><small>Saldo ${C.brl(rep.balance)}</small></button>
      </div>
      <div class="two" style="margin-top:14px">
        <div class="card"><h2>Avisos</h2><div class="list">${alerts.length ? alerts.map(alertRow).join('') : '<div class="empty">Nenhum aviso agora. 🎉</div>'}</div></div>
        <div class="card"><h2>Próximas entregas</h2><div class="list">${upcoming.length ? upcoming.map(x => `<button class="row click" data-act="${x.type === 'order' ? 'order-open' : 'job-open'}" data-id="${x.doc.id}"><div><b>${esc(clientName(x.doc.clientId))}</b><small>${esc(x.what)} · ${x.pieces} peças</small></div>${dueTag(x.due)}</button>`).join('') : '<div class="empty">Nada com prazo em aberto.</div>'}</div></div>
      </div>`;
  }
  function alertRow(a) {
    const act = a.refType === 'order' ? 'order-open' : a.refType === 'job' ? 'job-open' : a.refType === 'client' ? 'client-open' : a.refType === 'reminder' ? 'go' : '';
    const icon = { late: '⚠', today: '●', soon: '◔', payment: '$', reminder: '◷' }[a.kind] || '•';
    return `<button class="row click" data-to-area="${a.area || ''}" ${act === 'go' ? 'data-go="agenda"' : `data-act="${act}" data-id="${esc(a.refId)}"`}><div><b>${icon} ${esc(a.title)}</b><small>${esc(a.body)}</small></div></button>`;
  }
  function renderAlerts(el) {
    const section = area => { const list = currentAlerts(area); return `<div class="card"><h2><span class="area-dot ${area}"></span>${AREA[area].label}</h2><div class="list">${list.length ? list.map(alertRow).join('') : '<div class="empty">Nenhum aviso agora.</div>'}</div></div>`; };
    const order = [ui.area].concat(areasOn.filter(a => a !== ui.area));
    el.innerHTML = `<div class="heading"><div><h1>Avisos</h1><div class="muted">Prazos, atrasos, pagamentos pendentes e lembretes, separados por área.</div></div><button data-act="cfg-tab" data-tab="avisos">Avisos no celular</button></div>${order.map(section).join('')}`;
  }
  // ======================= Clientes (campo reutilizável) =======================
  function clientField(selectedId = '', area = ui.area, required = true) {
    const list = clientsOf(area).concat(selectedId && !clientsOf(area).some(c => c.id === selectedId) && find('clients', selectedId) ? [find('clients', selectedId)] : []).slice().sort((a, b) => a.name.localeCompare(b.name));
    return `<label class="wide">Cliente<select data-client-select ${required ? 'required' : ''}><option value="">Selecione…</option><option value="__new">＋ Cadastrar novo cliente</option>${list.map(c => `<option value="${c.id}" ${c.id === selectedId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <div class="wide form hidden" data-client-new style="gap:10px"><label>Nome do cliente<input data-cn-name placeholder="Nome"></label><label>WhatsApp<input data-cn-phone data-phone inputmode="tel" placeholder="(99) 99999-9999"></label></div>`;
  }
  function bindClientField(m) {
    const sel = m.q('[data-client-select]'), box = m.q('[data-client-new]');
    sel.addEventListener('change', () => { box.classList.toggle('hidden', sel.value !== '__new'); if (sel.value === '__new') m.q('[data-cn-name]').focus(); sel.dispatchEvent(new CustomEvent('client-changed', { bubbles: true })); });
  }
  function readClient(m, area = ui.area) {
    const sel = m.q('[data-client-select]');
    if (sel.value === '__new') {
      const name = m.q('[data-cn-name]').value.trim(); if (!name) throw new Error('Digite o nome do novo cliente.');
      const phone = maskPhone(m.q('[data-cn-phone]').value), key = phoneKey(phone);
      // Mesmo telefone (ou o cliente já criado nesta mesma tela) → usa o cadastro que já existe, não cria outro.
      const same = (sel.dataset.madeId && find('clients', sel.dataset.madeId)) || (key && get('clients').find(c => phoneKey(c.phone) === key));
      if (same) { sel.dataset.madeId = same.id; return same.id; }
      const c = upsert('clients', { id: C.uid('cli'), name, phone, area, city: '', notes: '', createdAt: new Date().toISOString() });
      sel.dataset.madeId = c.id;
      return c.id;
    }
    if (!sel.value) throw new Error('Escolha o cliente.');
    return sel.value;
  }

  // ======================= Itens (orçamento e pedido) =======================
  function itemRow(it = {}, quote = false) {
    const prods = get('products').filter(p => p.active !== false).map(p => p.name);
    const other = it.product && !prods.includes(it.product);
    return `<div class="line q" data-item><label>Produto<select data-f="productSel"><option value="">Escolha…</option>${prods.map(n => `<option ${n === it.product ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="__outro" ${other ? 'selected' : ''}>Outro (escrever)</option></select><input data-f="productTxt" list="cmExtraModels" class="${other ? '' : 'hidden'}" value="${other ? esc(it.product) : ''}" placeholder="Nome do produto" style="margin-top:6px"></label><label>Qtd.<input data-f="qty" type="number" min="1" step="1" inputmode="numeric" value="${esc(it.qty || '')}" required></label><label>Tamanho<input data-f="size" value="${esc(it.size || '')}" placeholder="opcional"></label><label>Cor<input data-f="color" value="${esc(it.color || '')}" placeholder="opcional"></label><label>Valor unit.<input data-f="unit" inputmode="decimal" value="${it.unit != null && it.unit !== '' ? C.moneyInput(it.unit) : ''}" placeholder="0,00" required></label><div class="np-wrap"><input type="hidden" data-f="noPiece" value="${it.noPiece === true ? '1' : it.noPiece === false ? '0' : ''}"><button type="button" class="small np-btn" data-x="nopiece"></button></div><button type="button" class="small danger" data-x="rm" aria-label="Remover item">✕</button>${quote ? quoteExtras(it) : ''}</div>`;
  }
  // Orçamento: linha igual à planilha da Camomila (QTDE · MODELO · COR · TAMANHO · VALOR · TOTAL) + foto opcional.
  // ---------- Fotos (várias por orçamento, pedido ou peça da OS) ----------
  const MAX_PHOTOS = 8;
  const imgsOf = x => (x && Array.isArray(x.imgs) && x.imgs.length ? x.imgs : (x && x.img ? [x.img] : [])).filter(Boolean);
  function galleryHtml(imgs, small = false) {
    imgs = (imgs || []).filter(Boolean);
    return `<div class="gal${small ? ' gal-sm' : ''}" data-gal${small ? ' data-small' : ''}><input type="hidden" data-gal-val value="${esc(JSON.stringify(imgs))}"><div class="gal-grid">
      ${imgs.map((src, i) => `<div class="gal-it"><span class="gal-img" data-x="gal-view" data-i="${i}" style="background-image:url('${src}')" title="Ver maior"></span><button type="button" class="gal-rm" data-x="gal-rm" data-i="${i}" aria-label="Tirar foto">×</button></div>`).join('')}
      ${imgs.length < MAX_PHOTOS ? `<label class="gal-add" title="Adicionar fotos"><span>＋</span><small>${imgs.length ? 'Mais fotos' : (small ? 'Fotos' : 'Adicionar fotos')}</small><input type="file" accept="image/*" multiple data-x="gal-file" hidden></label>` : ''}</div></div>`;
  }
  const readGal = el => { try { return JSON.parse((el && el.querySelector('[data-gal-val]') || {}).value || '[]'); } catch (_) { return []; } };
  const setGal = (gal, imgs) => { const small = gal.hasAttribute('data-small'), form = gal.closest('form'); gal.outerHTML = galleryHtml(imgs.slice(0, MAX_PHOTOS), small); if (form) form.dispatchEvent(new Event('input', { bubbles: true })); };
  document.addEventListener('change', async e => {
    if (!e.target.matches('[data-x=gal-file]')) return;
    const gal = e.target.closest('[data-gal]'), files = [...e.target.files], cur = readGal(gal);
    if (cur.length + files.length > MAX_PHOTOS) toast(`Até ${MAX_PHOTOS} fotos por vez.`);
    try { for (const f of files.slice(0, MAX_PHOTOS - cur.length)) cur.push(await shrinkImg(f, 1000)); setGal(gal, cur); } catch (err) { toast(err.message); }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-x=gal-rm],[data-x=gal-view]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const gal = b.closest('[data-gal]'), imgs = readGal(gal), i = Number(b.dataset.i);
    if (b.dataset.x === 'gal-rm') { imgs.splice(i, 1); setGal(gal, imgs); return; }
    const v = document.createElement('div'); v.className = 'gal-viewer'; v.innerHTML = `<img src="${imgs[i]}" alt=""><button type="button" aria-label="Fechar">✕</button>`;
    v.onclick = () => v.remove(); document.body.append(v);
  }, true);
  function quoteExtras(it) {
    return `<div class="qx" data-qx><span class="qx-thumb" data-thumb style="${it.img ? `background-image:url('${it.img}')` : ''}">${it.img ? '' : '🖼'}</span><input type="hidden" data-f="img" value="${esc(it.img || '')}">
      <div class="qx-btns"><label class="btnlike small">${it.img ? 'Trocar foto' : '＋ Foto da arte (opcional)'}<input type="file" accept="image/*" data-x="img-file" hidden></label>${it.img ? '<button type="button" class="small" data-x="img-rm">Tirar</button>' : ''}</div></div>`;
  }
  function quoteRow(it = {}) {
    const model = [it.product, it.desc].filter(Boolean).join(' ');
    const tot = C.qtyOf(it.qty) * (Number(it.unit) || 0);
    return `<div class="line qq" data-item><label>Qtde<input data-f="qty" type="number" min="1" step="1" inputmode="numeric" value="${esc(it.qty || '')}" placeholder="0"></label>
      <label class="qq-model">Modelo<input data-f="model" list="qModels" value="${esc(model)}" placeholder="Ex.: Camiseta 2 estampas f/c LOGO 2"></label>
      <label>Cor<input data-f="color" value="${esc(it.color || '')}" placeholder="Ex.: Preta"></label>
      <label>Tamanho<input data-f="size" list="qSizes" value="${esc(it.size || '')}" placeholder="Ex.: M"></label>
      <label>Valor (R$)<input data-f="unit" data-money inputmode="decimal" value="${it.unit ? C.brl(it.unit).replace('R$', '').trim() : ''}" placeholder="0,00"></label>
      <div class="qq-tot"><span>Total</span><b data-rowtotal>${C.brl(tot)}</b></div>
      <div class="np-wrap"><input type="hidden" data-f="noPiece" value="${it.noPiece === true ? '1' : it.noPiece === false ? '0' : ''}"><button type="button" class="small np-btn" data-x="nopiece"></button></div><button type="button" class="small danger" data-x="rm" aria-label="Remover item">✕</button></div>`;
  }
  function shrinkImg(file, max = 1000) {
    return new Promise((res, rej) => {
      const r = new FileReader(); r.onerror = () => rej(new Error('Não deu para ler a imagem.'));
      r.onload = () => { const im = new Image(); im.onerror = () => rej(new Error('Esse arquivo não é uma imagem.')); im.onload = () => {
        const sc = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc);
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
        let q = 0.82, out = cv.toDataURL('image/jpeg', q); while (out.length > 240000 && q > 0.45) { q -= 0.08; out = cv.toDataURL('image/jpeg', q); }
        res(out); }; im.src = r.result; };
      r.readAsDataURL(file);
    });
  }
  function itemsEditor(items, quote = false) {
    return `<div class="wide"><div class="lines" data-items ${quote ? 'data-quote' : ''}>${(items && items.length ? items : [{}]).map(it => quote ? quoteRow(it) : itemRow(it)).join('')}</div>
      <div class="actions" style="margin-top:8px"><button type="button" class="small" data-x="add-item">＋ Adicionar item</button></div></div><div class="wide total"><span>Total <small class="muted" data-pieces></small></span><b data-total>R$ 0,00</b></div>`;
  }
  function npOf(r) { const v = (r.querySelector('[data-f=noPiece]') || {}).value; return v === '1' ? { noPiece: true } : v === '0' ? { noPiece: false } : {}; }
  function rowProduct(r) { const mdl = r.querySelector('[data-f=model]'); if (mdl) return mdl.value.trim(); const sel = r.querySelector('[data-f=productSel]'); if (!sel) return ''; return sel.value === '__outro' ? r.querySelector('[data-f=productTxt]').value.trim() : sel.value; }
  function paintNoPiece(r) { // botão de cada item: conta ou não conta como peça (automático pelo nome, ou escolhido)
    const b = r.querySelector('[data-x=nopiece]'); if (!b) return;
    const it = { product: rowProduct(r), ...npOf(r) }, piece = C.isPiece(it), auto = it.noPiece === undefined;
    b.textContent = piece ? '👕 Conta como peça' : '🚫 Não conta como peça'; b.classList.toggle('np-off', !piece);
    b.title = (auto ? 'Automático pelo nome. ' : 'Escolhido à mão. ') + 'Clique para trocar.';
  }
  function readItems(m) {
    const productOf = r => { const mdl = r.querySelector('[data-f=model]'); if (mdl) return mdl.value.trim(); const sel = r.querySelector('[data-f=productSel]').value; return sel === '__outro' ? r.querySelector('[data-f=productTxt]').value.trim() : sel; };
    return m.qa('[data-item]').map(r => ({ product: productOf(r), qty: C.qtyOf(r.querySelector('[data-f=qty]').value), size: r.querySelector('[data-f=size]').value.trim(), color: r.querySelector('[data-f=color]').value.trim(), unit: C.parseMoney(r.querySelector('[data-f=unit]').value),
      ...(r.querySelector('[data-qx]') ? { img: r.querySelector('[data-f=img]').value } : {}), ...npOf(r) }))
      .filter(it => it.product || it.qty);
  }
  function bindItems(m) {
    const upd = () => { const items = readItems(m); m.q('[data-total]').textContent = C.brl(C.itemsTotal(items)); m.q('[data-pieces]').textContent = `· ${C.piecesOf(items)} peças`;
      m.qa('[data-item]').forEach(r => { paintNoPiece(r); const t = r.querySelector('[data-rowtotal]'); if (t) t.textContent = C.brl(C.qtyOf(r.querySelector('[data-f=qty]').value) * C.parseMoney(r.querySelector('[data-f=unit]').value)); }); };
    m.el.addEventListener('input', e => { if (e.target.closest('[data-item]')) upd(); });
    const setItemImg = (qx, img) => { qx.outerHTML = quoteExtras({ img }); };
    m.el.addEventListener('change', async e => {
      if (e.target.matches('[data-x=img-file]') && e.target.files[0]) { const qx = e.target.closest('[data-qx]'); try { setItemImg(qx, await shrinkImg(e.target.files[0])); } catch (err) { toast(err.message); } }
    });
    m.el.addEventListener('change', e => { if (e.target.matches('[data-f=productSel]')) { const t = e.target.closest('[data-item]').querySelector('[data-f=productTxt]'); t.classList.toggle('hidden', e.target.value !== '__outro'); if (e.target.value === '__outro') t.focus(); upd(); } });
    m.el.addEventListener('click', e => {
      if (e.target.matches('[data-x=add-item]')) { const isQ = m.q('[data-items]').hasAttribute('data-quote'); m.q('[data-items]').insertAdjacentHTML('beforeend', isQ ? quoteRow({}) : itemRow({})); m.qa('[data-item]').pop().querySelector(isQ ? '[data-f=qty]' : 'select').focus(); }
      if (e.target.matches('[data-x=nopiece]')) { const r = e.target.closest('[data-item]'), h = r.querySelector('[data-f=noPiece]'); h.value = C.isPiece({ product: rowProduct(r), ...npOf(r) }) ? '1' : '0'; upd(); }
      if (e.target.matches('[data-x=img-rm]')) setItemImg(e.target.closest('[data-qx]'), '');
      if (e.target.matches('[data-x=rm]') && e.target.closest('[data-item]')) { if (m.qa('[data-item]').length > 1) e.target.closest('[data-item]').remove(); upd(); }
    });
    upd();
  }
  function validItems(items) {
    if (!items.length) throw new Error('Adicione pelo menos um item.');
    items.forEach((it, i) => { if (!it.product) throw new Error(`Preencha o produto/modelo do item ${i + 1}.`); if (it.qty < 1) throw new Error(`Informe a quantidade de "${it.product}".`); });
    return items;
  }

  // ======================= Produção própria =======================
  function renderProducao(el) {
    const tabs = [['quadro', 'Quadro de produção'], ['pedidos', 'Pedidos']];
    if (!tabs.some(t => t[0] === ui.prodTab)) ui.prodTab = 'quadro';
    el.innerHTML = `<div class="heading"><div><h1>Pedidos</h1><div class="muted">Pedido → produção → entrega. Os orçamentos ficam na aba Orçamentos.</div></div><div class="actions"><button class="primary" data-act="order-new">＋ Pedido</button></div></div>
      <div class="tabs">${tabs.map(([k, l]) => `<button data-act="prod-tab" data-tab="${k}" class="${ui.prodTab === k ? 'sel' : ''}">${l}</button>`).join('')}</div>${periodBar()}<div data-body></div>`;
    const body = el.querySelector('[data-body]');
    if (ui.prodTab === 'quadro') renderBoard(body); else renderOrders(body);
  }

  // Filtro de período dos pedidos (pela data do pedido): hoje, semana, mês, ano, um mês anterior ou todos.
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  function inPeriod(o) {
    const p = ui.ordPeriod || 'todos', d = o.date || '', t = today();
    if (p === 'todos') return true;
    if (p === 'hoje') return d === t;
    if (p === 'semana') { const wd = (new Date(t + 'T12:00').getDay() + 6) % 7, ini = C.shift(t, -wd), fim = C.shift(ini, 6); return d >= ini && d <= fim; }
    if (p === 'mes') return d.slice(0, 7) === t.slice(0, 7);
    if (p === 'ano') return d.slice(0, 4) === t.slice(0, 4);
    if (p.startsWith('m:')) return d.slice(0, 7) === p.slice(2);
    return true;
  }
  function periodBar() {
    const p = ui.ordPeriod || 'todos', t = today(), orders = get('orders');
    const n = k => { const old = ui.ordPeriod; ui.ordPeriod = k; const c = orders.filter(inPeriod).length; ui.ordPeriod = old; return c; };
    const months = [...new Set(orders.map(o => (o.date || '').slice(0, 7)).filter(m => m && m !== t.slice(0, 7)))].sort().reverse();
    const chips = [['hoje', 'Hoje'], ['semana', 'Esta semana'], ['mes', 'Este mês'], ['ano', 'Este ano'], ['todos', 'Todos']];
    return `<div class="os-bar period-bar"><div class="qchips">${chips.map(([k, l]) => `<button data-act="ord-period" data-p="${k}" class="${p === k ? 'sel' : ''}">${l} <span>${n(k)}</span></button>`).join('')}</div>
      <label class="period-old">Meses anteriores <select data-change="ord-month"><option value="">Escolher…</option>${months.map(m => `<option value="m:${m}" ${p === 'm:' + m ? 'selected' : ''}>${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)} (${orders.filter(o => (o.date || '').startsWith(m)).length})</option>`).join('')}</select></label></div>`;
  }
  // Cor da borda do cartão de acordo com a etapa: Iniciado vermelho, Em andamento azul, Concluído amarelo, Entregue verde.
  function stageColor(s, i) {
    const n = (s.name || '').toLowerCase();
    if (/conclu|pront|finaliz/.test(n)) return '#f5c518';
    if (/entreg/.test(n)) return '#3f9a3a';
    if (/andamento|produ/.test(n)) return '#1e88e5';
    if (/inici|novo|aberto/.test(n)) return '#e53935';
    return ['#e53935', '#1e88e5', '#f5c518', '#3f9a3a'][i] || 'var(--line)';
  }
  const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function orderMatch(o, q) {
    if (!q) return true; const c = find('clients', o.clientId) || {};
    const hay = [c.name, c.contact, o.title, o.notes, '#' + o.number, o.number, ...(o.items || []).flatMap(i => [i.product, i.model, i.color, i.size])].join(' ');
    return norm(q).split(/\s+/).filter(Boolean).every(w => norm(hay).includes(w));
  }
  var boardDnD = { el: null, on: false, dragId: null, pending: false, last: 0,
    end() { const b = boardDnD.el && boardDnD.el.querySelector('.board'); b && b.classList.remove('dnd'); boardDnD.mark(null); boardDnD.dragId = null; if (boardDnD.pending) { boardDnD.pending = false; setTimeout(render, 0); } }, cols: () => [...(boardDnD.el ? boardDnD.el.querySelectorAll('.col') : [])],
    colAt(x) { return boardDnD.cols().find(c => { const r = c.getBoundingClientRect(); return x >= r.left - 8 && x <= r.right + 8; }); },
    mark(c) { boardDnD.cols().forEach(k => k.classList.toggle('over', k === c)); } };
  function installBoardDnD() { // uma vez só, para a tela inteira
    if (boardDnD.on) return; boardDnD.on = true;
    document.addEventListener('dragover', e => { const el = boardDnD.el; if (!el || !el.isConnected || !boardDnD.dragId) return; boardDnD.last = Date.now(); const c = boardDnD.colAt(e.clientX); if (c) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } boardDnD.mark(c); });
    document.addEventListener('drop', e => { const el = boardDnD.el; if (!el || !el.isConnected) return; const id = boardDnD.dragId || e.dataTransfer.getData('text/plain'); const c = boardDnD.colAt(e.clientX); const wasDrag = !!boardDnD.dragId; boardDnD.pending = false; boardDnD.end(); if (wasDrag && id && c) { e.preventDefault(); setOrderStage(id, c.dataset.stage); } });
  }
  function renderBoard(el) {
    const stages = get('stages'), orders = get('orders'), t = today();
    const firstId = stages[0] && stages[0].id, stageOf = o => stages.some(s => s.id === o.stageId) ? o.stageId : firstId;
    const inProd = orders.filter(o => !C.orderDone(o)).reduce((a, o) => a + C.piecesOf(o.items), 0);
    const recentDone = o => !C.orderDone(o) || (o.deliveredAt && C.daysBetween(o.deliveredAt, t) <= 15);
    const q = ui.search.orders || '';
    el.innerHTML = `<div class="toolbar"><input type="search" data-search="orders" placeholder="⌕ Pesquisar cliente, nº do pedido ou produto" value="${esc(q)}"></div>${q ? `<div class="notice" style="margin-bottom:12px">Mostrando os pedidos que combinam com "<b>${esc(q)}</b>" (inclusive entregues antigos). Apague a pesquisa para ver todos.</div>` : ''}<div class="notice" style="margin-bottom:12px"><b>${inProd} peças</b> em produção agora. Arraste o cartão para mudar de etapa (no celular, use a caixinha do cartão).</div>
      <div class="board">${stages.map((s, i) => {
        const list = orders.filter(o => stageOf(o) === s.id && (ui.ordPeriod && ui.ordPeriod !== 'todos' ? inPeriod(o) : (q || recentDone(o))) && orderMatch(o, q)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
        const pcs = list.reduce((a, o) => a + C.piecesOf(o.items), 0);
        const bc = stageColor(s, i);
        return `<div class="col" style="border:2px solid ${bc};--bc:${bc}" data-stage="${s.id}"><div class="col-head"><span>${esc(s.name)}</span><span class="n">${pcs} pç · ${list.length}</span></div><div class="cards">${list.map(o => `<div class="kcard" style="border:2px solid ${bc}" draggable="true" data-order="${o.id}" data-act="order-open" data-id="${o.id}" tabindex="0"><h3>${esc(clientName(o.clientId))}</h3><div class="muted" style="font-size:12px">#${o.number} · ${esc((o.items || []).map(it => it.qty + ' ' + it.product).join(', ')).slice(0, 90)}</div><div class="meta"><span>${C.piecesOf(o.items)} peças</span>${dueTag(o.due, C.orderDone(o))}</div>${byLine(o)}<div class="kacts"><button class="small" data-act="order-open" data-id="${o.id}">✎ Editar</button><button class="small danger" data-act="order-del" data-id="${o.id}">Excluir</button></div><select data-change="order-stage" data-id="${o.id}" aria-label="Etapa">${stages.map(x => `<option value="${x.id}" ${x.id === s.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>`).join('') || '<div class="empty" style="font-size:12px">—</div>'}</div>${i === stages.length - 1 ? '<div class="hint" style="margin-top:6px">Entregues aparecem aqui por 15 dias.</div>' : ''}</div>`;
      }).join('')}</div>`;
    el.querySelectorAll('.kcard').forEach(card => {
      card.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', card.dataset.order); boardDnD.dragId = card.dataset.order; boardDnD.last = Date.now(); card.classList.add('dragging'); const b = el.querySelector('.board'); setTimeout(() => b && b.classList.add('dnd'), 0); });
      card.addEventListener('dragend', () => { card.classList.remove('dragging'); boardDnD.end(); });
      card.querySelector('select').addEventListener('click', e => e.stopPropagation());
    });
    // Solta em qualquer altura: a coluna é escolhida pela posição para o lado (não precisa subir o cartão até o topo da coluna).
    boardDnD.el = el; installBoardDnD();
  }
  function setOrderStage(id, stageId) {
    const o = find('orders', id); if (!o) return;
    const stages = get('stages'), last = stages[stages.length - 1];
    o.stageId = stageId; o.updatedAt = new Date().toISOString();
    o.deliveredAt = last && stageId === last.id ? (o.deliveredAt || today()) : null;
    upsert('orders', o); render();
    if (o.deliveredAt) toast('Pedido marcado como entregue.');
  }

  function renderOrders(el) {
    const q = (ui.search.orders || '').toLowerCase(), f = ui.search.ordersFilter || 'abertos';
    const s = state(), stages = new Map(s.stages.map(x => [x.id, x.name])), pays = s.payments;
    let list = s.orders.filter(o => inPeriod(o) && (f === 'todos' || (f === 'abertos' ? !C.orderDone(o) : C.orderDone(o))));
    if (q) list = list.filter(o => orderMatch(o, q));
    // ordenar: clique no título da coluna (de novo inverte) ou escolha em "Ordenar por"; o app lembra a escolha
    let so = { k: 'num', dir: 1 }; try { so = JSON.parse(localStorage.getItem('cm-local-ordsort')) || so; } catch (_) {}
    const stIdx = new Map(s.stages.map((x, i) => [x.id, i])), coll = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
    const KEYS = { num: o => Number(o.number) || 0, cli: o => clientName(o.clientId), pcs: o => C.piecesOf(o.items), due: o => o.due || '9999', stage: o => stIdx.has(o.stageId) ? stIdx.get(o.stageId) : 0, total: o => C.orderTotal(o), pay: o => { const t = C.orderTotal(o); return t ? C.paidSum(C.paymentsFor('order', o.id, pays)) / t : 1; } };
    const kf = KEYS[so.k] || KEYS.due;
    list.sort((a, b) => { const x = kf(a), y = kf(b); const r = typeof x === 'string' ? coll.compare(x, y) : x - y; return (r || (Number(a.number) - Number(b.number))) * so.dir; });
    const th = (k, label, cls = '') => `<th class="sortable ${cls} ${so.k === k ? 'on' : ''}" data-act="ord-sort" data-k="${k}" title="Ordenar">${label}${so.k === k ? (so.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    const sortSel = `<select data-ordsort title="Ordenar por">${[['num', 'Nº do pedido'], ['cli', 'Cliente (A–Z)'], ['stage', 'Etapa'], ['due', 'Prazo'], ['pcs', 'Peças'], ['total', 'Total'], ['pay', 'Pagamento']].map(([k, l]) => `<option value="${k}" ${so.k === k ? 'selected' : ''}>Ordenar: ${l}</option>`).join('')}</select>`;
    el.innerHTML = `<div class="toolbar"><input type="search" data-search="orders" placeholder="⌕ Pesquisar cliente, nº do pedido ou produto" value="${esc(ui.search.orders || '')}"><select data-search="ordersFilter"><option value="abertos">Em aberto</option><option value="entregues">Entregues</option><option value="todos">Todos</option></select>${sortSel}</div>
      <div class="card"><div class="table-wrap"><table class="table responsive"><thead><tr>${th('num', '#')}${th('cli', 'Cliente')}${th('pcs', 'Peças')}${th('due', 'Prazo')}${th('stage', 'Etapa')}${th('total', 'Total', 'right')}${th('pay', 'Pagamento')}</tr></thead><tbody>
      ${list.map(o => { const total = C.orderTotal(o), st = C.paymentStatus(total, C.paymentsFor('order', o.id, pays)); return `<tr class="click" data-act="order-open" data-id="${o.id}"><td>#${o.number}</td><td><b>${esc(clientName(o.clientId))}</b>${byLine(o)}</td><td data-l="Peças">${C.piecesOf(o.items)}</td><td>${dueTag(o.due, C.orderDone(o))}</td><td data-l="Etapa">${esc(stages.get(o.stageId) || s.stages[0]?.name || '')}</td><td class="right nowrap">${C.brl(total)}</td><td>${pill(st)}</td></tr>`; }).join('')}
      </tbody></table></div>${list.length ? '' : '<div class="empty">Nenhum pedido aqui.</div>'}</div>`;
    el.querySelector('[data-search=ordersFilter]').value = f;
    el.querySelector('[data-ordsort]').onchange = e => { const k = e.target.value; try { localStorage.setItem('cm-local-ordsort', JSON.stringify({ k, dir: 1 })); } catch (_) {} render(); };
  }

  function quoteStatus(q) { if (q.status === 'aprovado' || q.status === 'recusado') return q.status; const until = C.shift(q.date, Number(q.validDays) || 15); return until < today() ? 'vencido' : 'aberto'; }
  // ======================= Ordens de serviço =======================
  // Ficha que a Camomila emite para o cliente e para a produção: cliente, contato e as peças com modelo, tecido, cor e grade de tamanhos.
  const OS_STATUS = { aberta: { label: 'Aberta', cls: 'acc' }, producao: { label: 'Em produção', cls: 'parcial' }, pronta: { label: 'Pronta', cls: 'pago' }, entregue: { label: 'Entregue', cls: '' } };
  const OS_SIZES_ADULT = D.osSizes || ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG'];
  const OS_SIZES_KIDS = D.osKidsSizes || ['2', '4', '6', '8', '10', '12', '14', '16'];
  const osNum = n => String(n || 0).padStart(4, '0');
  const osPieces = o => (o.pieces || []).reduce((a, p) => a + osPieceQty(p), 0);
  const osPieceQty = p => Object.values(p.sizes || {}).reduce((a, n) => a + (Number(n) || 0), 0);
  const osTotal = o => (o.pieces || []).reduce((a, p) => a + osPieceQty(p) * (Number(p.unit) || 0), 0);
  const osLate = o => o.due && o.status !== 'entregue' && o.status !== 'pronta' && o.due < today();
  function osSuggestions() {
    const all = get('os'), uniq = (base, key) => [...new Set(base.concat(all.flatMap(o => (o.pieces || []).map(p => p[key])).filter(Boolean)))];
    return { models: uniq(D.osModels || [], 'model'), fabrics: uniq(D.osFabrics || [], 'fabric'), colors: uniq(['Colorida', 'Branca', 'Preta', 'Azul-marinho', 'Cinza', 'Verde', 'Amarela', 'Vermelha'], 'color') };
  }
  function renderOS(el) {
    const all = get('os'), f = ui.osFilter || 'ativas', q = (ui.search.os || '').toLowerCase();
    const by = st => all.filter(o => o.status === st);
    const active = all.filter(o => o.status !== 'entregue');
    const piecesOpen = active.reduce((a, o) => a + osPieces(o), 0), late = active.filter(osLate);
    let list = f === 'ativas' ? active : f === 'todas' ? all.slice() : f === 'atrasadas' ? late : by(f);
    if (q) list = list.filter(o => [clientName(o.clientId), o.contact, osNum(o.number), ...(o.pieces || []).map(p => `${p.model} ${p.fabric} ${p.color}`)].join(' ').toLowerCase().includes(q));
    list.sort((a, b) => (b.number || 0) - (a.number || 0));
    const chips = [['ativas', 'Em andamento', active.length], ['aberta', 'Abertas', by('aberta').length], ['producao', 'Em produção', by('producao').length], ['pronta', 'Prontas', by('pronta').length], ['entregue', 'Entregues', by('entregue').length], ['atrasadas', 'Atrasadas', late.length], ['todas', 'Todas', all.length]];
    const acts = o => `<button class="small" data-act="os-open" data-id="${o.id}">✎ Editar</button><button class="small" data-act="os-pdf" data-id="${o.id}">🖨 Imprimir</button><button class="small" data-act="os-dup" data-id="${o.id}">Duplicar</button><button class="small btn-del" data-act="os-del" data-id="${o.id}" title="Excluir ordem de serviço" aria-label="Excluir ordem de serviço"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>${o.orderId && find('orders', o.orderId) ? `<button class="small" data-act="os-order" data-id="${o.id}">Ver pedido</button>` : `<button class="small primary" data-act="os-to-order" data-id="${o.id}">Gerar pedido</button>`}`;
    const card = o => {
      const st = OS_STATUS[o.status] || OS_STATUS.aberta, img = (o.pieces || []).find(p => p.img), pcs = osPieces(o);
      const lines = (o.pieces || []).map(p => `<li><b>${osPieceQty(p)}×</b> ${esc(p.model || 'Peça')}${p.fabric ? ` <span class="muted">· ${esc(p.fabric)}</span>` : ''}${p.color ? ` <span class="muted">· ${esc(p.color)}</span>` : ''}</li>`).join('');
      return `<article class="os-card ${osLate(o) ? 'late' : ''}" data-act="os-edit" data-id="${o.id}">
        <div class="os-top"><span class="os-n">OS ${osNum(o.number)}</span><select class="os-st ${st.cls}" data-os-status="${o.id}" aria-label="Situação">${Object.entries(OS_STATUS).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>
        <div class="os-mid">${img ? `<span class="os-img" style="background-image:url('${img.img}')"></span>` : '<span class="os-img empty">✂</span>'}
          <div><h3>${esc(clientName(o.clientId))}</h3>${o.contact ? `<div class="muted">Contato: ${esc(o.contact)}</div>` : ''}<ul class="os-lines">${lines || '<li class="muted">Sem peças ainda</li>'}</ul></div></div>
        <div class="os-foot"><div><span class="os-pcs">${pcs}</span> peças</div><div class="${osLate(o) ? 'late-txt' : 'muted'}">${o.due ? `${osLate(o) ? 'Atrasada · ' : 'Entrega '}${C.br(o.due)}` : 'Sem data de entrega'}</div></div>
        ${byLine(o)}<div class="os-acts">${acts(o)}</div>
      </article>`;
    };
    const statusSel = o => { const st = OS_STATUS[o.status] || OS_STATUS.aberta; return `<select class="os-st ${st.cls}" data-os-status="${o.id}" aria-label="Situação">${Object.entries(OS_STATUS).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>`; };
    const row = o => { const img = (o.pieces || []).find(p => p.img);
      return `<tr class="click ${osLate(o) ? 'late' : ''}" data-act="os-edit" data-id="${o.id}"><td><b>${osNum(o.number)}</b></td>
        <td><div class="os-li-c">${img ? `<span class="os-thumb" style="background-image:url('${img.img}')"></span>` : ''}<div><b>${esc(clientName(o.clientId))}</b>${o.contact ? `<small class="muted" style="display:block">${esc(o.contact)}</small>` : ''}${byLine(o)}</div></div></td>
        <td data-l="Peças">${(o.pieces || []).map(p => `<div><b>${osPieceQty(p)}×</b> ${esc(p.model || 'Peça')}${p.color ? ` <span class="muted">· ${esc(p.color)}</span>` : ''}</div>`).join('') || '<span class="muted">—</span>'}</td>
        <td data-l="Total" class="nowrap"><b>${osPieces(o)}</b> pç</td><td data-l="Entrega" class="${osLate(o) ? 'late-txt' : ''}">${o.due ? C.br(o.due) : '—'}</td><td>${statusSel(o)}</td>
        <td><div class="qacts">${acts(o)}</div></td></tr>`; };
    const view = (() => { try { return localStorage.getItem('cm-local-os-view') || 'blocos'; } catch (_) { return 'blocos'; } })();
    const lostN = lostOS().length, lostBox = lostN ? `<div class="trial-banner" style="background:#e8f4ff;border-color:#6aa8e8;color:#0d3a66"><span aria-hidden="true">🛟</span><div><b>${lostN} ordem(ns) de serviço não estão na lista</b>, mas os pedidos/orçamentos ainda apontam para elas. Dá para refazer a partir deles (modelo, cor, tamanhos e quantidades). <button class="small primary" data-act="os-recover" style="margin-left:8px">Recuperar agora</button></div></div>` : '';
    el.innerHTML = `${lostBox}<div class="heading"><div><h1>Ordens de serviço</h1><div class="muted">Cliente, contato e cada peça com modelo, tecido, cor e grade de tamanhos. Imprime bonito e vira pedido.</div></div><div class="actions"><button class="primary" data-act="os-new">＋ Ordem de serviço</button></div></div>
      <div class="grid" style="margin-bottom:14px">
        <button class="metric acc" data-act="os-filter" data-f="aberta"><span>Abertas</span><b>${by('aberta').length}</b><small>esperando produção</small></button>
        <button class="metric" data-act="os-filter" data-f="producao"><span>Em produção</span><b>${by('producao').length}</b><small>na costura / estampa</small></button>
        <button class="metric ok" data-act="os-filter" data-f="pronta"><span>Prontas</span><b>${by('pronta').length}</b><small>para entregar</small></button>
        <button class="metric ${late.length ? 'bad' : ''}" data-act="os-filter" data-f="${late.length ? 'atrasadas' : 'ativas'}"><span>Peças em andamento</span><b>${piecesOpen}</b><small>${late.length ? `${late.length} OS atrasada${late.length === 1 ? '' : 's'}` : 'nenhuma atrasada'}</small></button>
      </div>
      <div class="toolbar"><input type="search" data-search="os" placeholder="⌕ Buscar por cliente, contato, número, modelo, tecido ou cor" value="${esc(ui.search.os || '')}"></div>
      <div class="os-bar"><div class="qchips">${chips.map(([k, l, n]) => `<button data-act="os-filter" data-f="${k}" class="${f === k ? 'sel' : ''}">${l} <span>${n}</span></button>`).join('')}</div>
        <div class="viewsw" role="group" aria-label="Modo de ver"><button data-act="os-view" data-v="blocos" class="${view === 'blocos' ? 'sel' : ''}">▦ Blocos</button><button data-act="os-view" data-v="lista" class="${view === 'lista' ? 'sel' : ''}">☰ Lista</button></div></div>
      ${list.length ? (view === 'lista' ? `<div class="card"><div class="table-wrap"><table class="table responsive os-table"><thead><tr><th>Nº</th><th>Cliente</th><th>Peças</th><th>Total</th><th>Entrega</th><th>Situação</th><th></th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div></div>` : `<div class="os-grid">${list.map(card).join('')}</div>`) : `<div class="card"><div class="empty">${all.length ? 'Nenhuma ordem de serviço neste filtro.' : 'Nenhuma ordem de serviço ainda. Clique em “＋ Ordem de serviço”.'}</div></div>`}`;
  }

  // ---- Formulário ----
  function osSizeBox(size, n, custom = false) {
    return `<label class="sz ${Number(n) > 0 ? 'on' : ''}">${custom ? `<input class="sz-name" data-sz-name value="${esc(size)}" placeholder="Tam." maxlength="6">` : `<span>${esc(size)}</span>`}<input type="number" min="0" inputmode="numeric" data-sz="${esc(size)}" value="${Number(n) > 0 ? Number(n) : ''}" placeholder="0"></label>`;
  }
  function osPieceHtml(p = {}, i = 0) {
    const sizes = p.sizes || {}, known = OS_SIZES_ADULT.concat(OS_SIZES_KIDS), extra = Object.keys(sizes).filter(k => !known.includes(k));
    const kidsOn = OS_SIZES_KIDS.some(k => Number(sizes[k]) > 0) || p.kids;
    return `<section class="os-piece" data-piece>
      <div class="os-piece-h"><b data-piece-title>Peça ${i + 1}</b><span class="os-piece-tot"><b data-piece-qty>${osPieceQty(p)}</b> peças</span><div class="actions"><button type="button" class="small" data-x="piece-dup" title="Copiar esta peça (ex.: mesmo modelo em outra cor)">Copiar</button><button type="button" class="small danger" data-x="piece-rm" aria-label="Remover peça">✕</button></div></div>
      <div class="os-piece-b">
        <div class="os-art"><span class="os-art-l">Arte / modelo</span>${galleryHtml(imgsOf(p), true)}</div>
        <div class="os-fields">
          <div class="os-row"><label>Modelo<input data-p="model" list="osModels" value="${esc(p.model || '')}" placeholder="Ex.: Camiseta"></label><label>Tipo de tecido<input data-p="fabric" list="osFabrics" value="${esc(p.fabric || '')}" placeholder="Ex.: 100% poliéster (sublimada)"></label><label>Cor<input data-p="color" list="osColors" value="${esc(p.color || '')}" placeholder="Ex.: Colorida"></label></div>
          <div class="sz-wrap"><div class="sz-h"><span>Tamanhos e quantidades</span><label class="chk"><input type="checkbox" data-x="kids" ${kidsOn ? 'checked' : ''}> Infantil</label></div>
            <div class="sz-grid">${OS_SIZES_ADULT.map(s => osSizeBox(s, sizes[s])).join('')}</div>
            <div class="sz-grid kids" ${kidsOn ? '' : 'hidden'}>${OS_SIZES_KIDS.map(s => osSizeBox(s, sizes[s])).join('')}</div>
            <div class="sz-grid extra" data-extra>${extra.map(s => osSizeBox(s, sizes[s], true)).join('')}<button type="button" class="sz-add" data-x="sz-add">＋ outro tamanho</button></div></div>
          <div class="os-row two"><label>Detalhes / personalização<input data-p="details" value="${esc(p.details || '')}" placeholder="Ex.: escudo no peito, nomes e números nas costas"></label><label>Valor unitário (opcional)<input data-p="unit" data-money inputmode="decimal" value="${p.unit ? C.brl(p.unit).replace('R$', '').trim() : ''}" placeholder="0,00"></label></div>
        </div></div></section>`;
  }
  function openOS(id, prefill) {
    const s = get('settings'), existing = id ? find('os', id) : null, sug = osSuggestions();
    const o = existing ? JSON.parse(JSON.stringify(existing)) : { id: C.uid('os'), number: C.nextNumber(get('os')), date: today(), due: C.defaultDue(today(), s.dueDays, s.holidays), status: 'aberta', contact: '', phone: '', pieces: [{}], notes: '', showPrices: false, createdAt: new Date().toISOString() };
    if (prefill) Object.assign(o, prefill);
    const dl = (idd, arr) => `<datalist id="${idd}">${arr.map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
    const m = modal({ title: existing ? `Ordem de serviço ${osNum(o.number)}${o.createdBy ? ' · feito por ' + o.createdBy : ''}` : 'Nova ordem de serviço', wide: true, draft: prefill ? 'os-orc-' + (prefill.quoteId || '') : 'os-' + (existing ? o.id : 'novo'), reopen: () => openOS(id, prefill),
      body: `<form class="form os-form" data-form>${clientField(o.clientId, 'producao')}
        <label>Contato<input data-f="contact" value="${esc(o.contact || '')}" placeholder="Quem fala pelo cliente (ex.: Everton)"></label><label>WhatsApp do contato<input data-f="phone" data-phone inputmode="tel" value="${esc(o.phone || '')}" placeholder="(99) 99999-9999"></label>
        <label>Criado em<input type="date" data-f="date" value="${o.date}" required></label><label>Entrega prevista<input type="date" data-f="due" value="${o.due || ''}"></label>
        <label>Situação<select data-f="status">${Object.entries(OS_STATUS).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
        <h3>Peças <small class="muted" style="font-weight:500">· preencha só os tamanhos que vai produzir</small></h3>
        <div class="wide"><div data-pieces>${(o.pieces.length ? o.pieces : [{}]).map(osPieceHtml).join('')}</div><button type="button" class="os-add" data-x="piece-add">＋ Adicionar outra peça</button></div>
        <div class="wide os-summary" data-summary></div>
        <label class="wide">Observações<textarea data-f="notes" rows="3" placeholder="Ex.: arte aprovada pelo WhatsApp, entregar na loja…">${esc(o.notes || '')}</textarea></label>
        <label class="wide chk"><input type="checkbox" data-f="showPrices" ${o.showPrices ? 'checked' : ''}> Mostrar os valores na impressão (deixe desmarcado para a ficha da produção)</label>
        ${dl('osModels', sug.models)}${dl('osFabrics', sug.fabrics)}${dl('osColors', sug.colors)}</form>`,
      footer: `${existing ? '<button class="danger" data-x="del">Excluir</button>' : ''}<button data-x="to-order">${o.orderId && find('orders', o.orderId) ? 'Ver pedido' : 'Gerar pedido'}</button><button data-x="save">Salvar</button><button class="primary" data-x="print">Salvar e imprimir</button>` });
    bindClientField(m);
    const box = m.q('[data-pieces]');
    const renumber = () => m.qa('[data-piece]').forEach((p, i) => { p.querySelector('[data-piece-title]').textContent = `Peça ${i + 1}`; });
    const readPiece = el => {
      const sizes = {};
      el.querySelectorAll('[data-sz]').forEach(inp => { const box = inp.closest('.sz'), nm = box.querySelector('[data-sz-name]'), key = (nm ? nm.value.trim().toUpperCase() : inp.dataset.sz); const n = Math.max(0, Math.floor(Number(inp.value) || 0)); if (key && n) sizes[key] = (sizes[key] || 0) + n; });
      const v = k => el.querySelector(`[data-p=${k}]`).value.trim();
      return { model: v('model'), fabric: v('fabric'), color: v('color'), details: v('details'), unit: C.parseMoney(v('unit')), imgs: readGal(el), img: readGal(el)[0] || '', sizes, kids: el.querySelector('[data-x=kids]').checked };
    };
    const summary = () => {
      const ps = m.qa('[data-piece]').map(readPiece), all = {}; let tot = 0, val = 0;
      ps.forEach((p, i) => { const q = osPieceQty(p); tot += q; val += q * (p.unit || 0); Object.entries(p.sizes).forEach(([k, n]) => { all[k] = (all[k] || 0) + n; }); m.qa('[data-piece-qty]')[i].textContent = q; });
      const order = OS_SIZES_ADULT.concat(OS_SIZES_KIDS);
      const sizes = Object.entries(all).sort((a, b) => (order.indexOf(a[0]) + 1 || 99) - (order.indexOf(b[0]) + 1 || 99));
      m.q('[data-summary]').innerHTML = `<div><span>Total de peças</span><b>${tot}</b></div><div class="sz-sum">${sizes.length ? sizes.map(([k, n]) => `<span><i>${esc(k)}</i>${n}</span>`).join('') : '<em class="muted">Digite as quantidades nos tamanhos.</em>'}</div>${val ? `<div><span>Valor total</span><b>${C.brl(val)}</b></div>` : ''}`;
    };
    m.el.addEventListener('input', e => {
      if (e.target.matches('[data-sz]')) e.target.closest('.sz').classList.toggle('on', Number(e.target.value) > 0);
      if (e.target.matches('[data-sz], [data-sz-name], [data-p=unit]')) summary();
    });
    m.el.addEventListener('click', e => {
      const x = e.target.closest('[data-x]'); if (!x) return; const piece = x.closest('[data-piece]');
      if (x.dataset.x === 'piece-add') { box.insertAdjacentHTML('beforeend', osPieceHtml({}, m.qa('[data-piece]').length)); m.qa('[data-piece]').pop().querySelector('[data-p=model]').focus(); summary(); }
      if (x.dataset.x === 'piece-dup') { const p = readPiece(piece); p.sizes = {}; piece.insertAdjacentHTML('afterend', osPieceHtml(p)); renumber(); summary(); piece.nextElementSibling.querySelector('[data-p=color]').select(); toast('Peça copiada: troque a cor e digite os tamanhos.'); }
      if (x.dataset.x === 'piece-rm') { if (m.qa('[data-piece]').length === 1) return toast('A OS precisa de pelo menos uma peça.'); piece.remove(); renumber(); summary(); }
      if (x.dataset.x === 'sz-add') { x.insertAdjacentHTML('beforebegin', osSizeBox('', '', true)); x.previousElementSibling.querySelector('[data-sz-name]').focus(); }
      if (x.dataset.x === 'kids') piece.querySelector('.sz-grid.kids').hidden = !x.checked;
      if (x.dataset.x === 'art-rm') { const p = readPiece(piece); p.img = ''; const i = m.qa('[data-piece]').indexOf(piece); piece.outerHTML = osPieceHtml(p, i); }
    });
    m.el.addEventListener('change', async e => {
      if (!e.target.matches('[data-x=art-file]') || !e.target.files[0]) return;
      const piece = e.target.closest('[data-piece]');
      try { const p = readPiece(piece); p.img = await shrinkImg(e.target.files[0], 1200); const i = m.qa('[data-piece]').indexOf(piece); piece.outerHTML = osPieceHtml(p, i); } catch (err) { toast(err.message); }
    });
    summary();
    const save = () => {
      try {
        const clientId = readClient(m, 'producao');
        const pieces = m.qa('[data-piece]').map(readPiece).filter(p => p.model || osPieceQty(p) || imgsOf(p).length);
        if (!pieces.length) throw new Error('Coloque pelo menos uma peça.');
        const noQty = pieces.findIndex(p => !osPieceQty(p)); if (noQty >= 0) throw new Error(`Peça ${noQty + 1}: digite a quantidade em pelo menos um tamanho.`);
        const noModel = pieces.findIndex(p => !p.model); if (noModel >= 0) throw new Error(`Peça ${noModel + 1}: escreva o modelo.`);
        Object.assign(o, { clientId, pieces, contact: m.q('[data-f=contact]').value.trim(), phone: m.q('[data-f=phone]').value.trim(), date: C.iso(m.q('[data-f=date]').value) || today(), due: C.iso(m.q('[data-f=due]').value) || '', status: m.q('[data-f=status]').value, notes: m.q('[data-f=notes]').value.trim(), showPrices: m.q('[data-f=showPrices]').checked, updatedAt: new Date().toISOString() });
        upsert('os', o);
        if (o.quoteId) { const q = find('quotes', o.quoteId); if (q && q.osId !== o.id) { q.osId = o.id; upsert('quotes', q); } }
        return true;
      } catch (err) { toast(err.message); return false; }
    };
    m.q('[data-x=save]').onclick = () => { if (save()) { m.clearDraft(); m.close(); render(); toast(`OS ${osNum(o.number)} salva.`); } };
    m.q('[data-x=print]').onclick = () => { if (save()) { m.clearDraft(); m.close(); render(); osPdf(o.id); } };
    m.q('[data-x=to-order]').onclick = () => { if (save()) { m.clearDraft(); m.close(); osToOrder(o.id); } };
    if (m.q('[data-x=del]')) m.q('[data-x=del]').onclick = async () => { if (await deleteOS(o.id)) { m.clearDraft(); m.close(); render(); } };
  }
  function osPdf(id) {
    const o = find('os', id); if (!o) return;
    const ctx = { client: find('clients', o.clientId), company: get('company') };
    window.CamomilaPDF.osSectors(o, ctx, { sectors: D.osSectors, full: () => window.CamomilaPDF.os(o, ctx), edit: () => openOS(o.id) });
  }
  function osToOrder(id) {
    const o = find('os', id); if (!o) return;
    if (o.orderId && find('orders', o.orderId)) return openOrder(o.orderId);
    const s = get('settings'), t = today(), order_ = OS_SIZES_ADULT.concat(OS_SIZES_KIDS);
    const items = (o.pieces || []).flatMap(p => Object.entries(p.sizes || {}).sort((a, b) => (order_.indexOf(a[0]) + 1 || 99) - (order_.indexOf(b[0]) + 1 || 99)).map(([size, qty]) => ({ product: [p.model, p.fabric].filter(Boolean).join(' — '), qty, size, color: p.color || '', unit: Number(p.unit) || 0 })));
    const order = { id: C.uid('ped'), number: C.nextNumber(get('orders')), clientId: o.clientId, date: t, due: o.due || C.defaultDue(t, s.dueDays, s.holidays), dueManual: !!o.due, items, stageId: get('stages')[0]?.id, notes: [`OS ${osNum(o.number)}`, o.contact ? `Contato: ${o.contact}` : '', ...(o.pieces || []).filter(p => p.details).map(p => `${p.model}: ${p.details}`), o.notes].filter(Boolean).join('\n'), osId: o.id, createdAt: new Date().toISOString() };
    upsert('orders', order); o.orderId = order.id; if (o.status === 'aberta') o.status = 'producao'; upsert('os', o);
    toast(`Pedido #${order.number} criado a partir da OS ${osNum(o.number)}.`); render(); openOrder(order.id);
  }
  function duplicateOS(id) {
    const o = find('os', id); if (!o) return; const s = get('settings');
    const copy = { ...JSON.parse(JSON.stringify(o)), id: C.uid('os'), number: C.nextNumber(get('os')), date: today(), due: C.defaultDue(today(), s.dueDays, s.holidays), status: 'aberta', createdAt: new Date().toISOString() };
    delete copy.orderId; delete copy.updatedAt; upsert('os', copy); render(); openOS(copy.id); toast(`OS ${osNum(copy.number)} criada (cópia da ${osNum(o.number)}).`);
  }
  function osWhatsApp(id) {
    const o = find('os', id); if (!o) return; const c = find('clients', o.clientId) || {}, co = get('company');
    const lines = (o.pieces || []).map(p => `• ${osPieceQty(p)}x ${p.model}${p.fabric ? ' — ' + p.fabric : ''}${p.color ? ' — ' + p.color : ''}\n   ${Object.entries(p.sizes || {}).map(([k, n]) => `${k}: ${n}`).join(' · ')}`).join('\n');
    const text = `Olá${o.contact ? ', ' + o.contact.split(' ')[0] : ''}! Confere a ordem de serviço nº ${osNum(o.number)} da ${co.name || app.name}:\n\n${lines}\n\n*Total: ${osPieces(o)} peças*${o.due ? `\nEntrega prevista: ${C.br(o.due)}` : ''}\n\nEstá tudo certo? 😊`;
    const url = waLink(o.phone || c.phone, text); if (url) window.open(url, '_blank', 'noopener');
  }

  // ======================= Orçamentos (aba própria) =======================
  const QUOTE_TAG = { aberto: '<span class="pill acc">Aberto</span>', aprovado: '<span class="pill pago">Aprovado</span>', recusado: '<span class="pill">Recusado</span>', vencido: '<span class="pill late">Vencido</span>' };
  function renderQuotesPage(el) {
    const all = get('quotes'), q = (ui.search.quotes || '').toLowerCase(), f = ui.quoteFilter || 'todos', t = today();
    const sum = st => all.filter(x => quoteStatus(x) === st);
    const tot = l => l.reduce((a, x) => a + C.itemsTotal(x.items), 0);
    const open = sum('aberto'), ok = sum('aprovado'), late = sum('vencido'), no = sum('recusado');
    const monthAll = all.filter(x => (x.date || '').slice(0, 7) === t.slice(0, 7)), monthOk = monthAll.filter(x => quoteStatus(x) === 'aprovado');
    const rate = monthAll.length ? Math.round(monthOk.length / monthAll.length * 100) : 0;
    const expiring = open.filter(x => C.shift(x.date, Number(x.validDays) || 15) <= C.shift(t, 3)).length;
    let list = f === 'todos' ? all.slice() : all.filter(x => quoteStatus(x) === f);
    if (q) list = list.filter(x => (clientName(x.clientId) + ' ' + x.number + ' ' + (x.title || '') + ' ' + (x.items || []).map(i => i.product).join(' ')).toLowerCase().includes(q));
    list.sort((a, b) => (b.number || 0) - (a.number || 0));
    const chips = [['todos', 'Todos', all.length], ['aberto', 'Em aberto', open.length], ['vencido', 'Vencidos', late.length], ['aprovado', 'Aprovados', ok.length], ['recusado', 'Recusados / cancelados', no.length]];
    el.innerHTML = `<div class="heading"><div><h1>Orçamentos</h1><div class="muted">Monte, envie e acompanhe. Aprovou? Vira pedido com um toque.</div></div><div class="actions"><button class="primary" data-act="quote-new">＋ Orçamento</button></div></div>
      <div class="grid" style="margin-bottom:14px">
        <button class="metric acc" data-act="quote-filter" data-f="aberto"><span>Em aberto</span><b>${C.brl(tot(open))}</b><small>${open.length} orçamento${open.length === 1 ? '' : 's'}${expiring ? ` · ${expiring} vence${expiring === 1 ? '' : 'm'} em até 3 dias` : ''}</small></button>
        <button class="metric ok" data-act="quote-filter" data-f="aprovado"><span>Aprovados</span><b>${C.brl(tot(ok))}</b><small>${ok.length} ${ok.length === 1 ? 'virou pedido' : 'viraram pedido'}</small></button>
        <button class="metric bad" data-act="quote-filter" data-f="vencido"><span>Vencidos</span><b>${late.length}</b><small>sem resposta no prazo</small></button>
        <button class="metric" data-act="quote-filter" data-f="todos"><span>Aprovação no mês</span><b>${rate}%</b><small>${monthOk.length} de ${monthAll.length} no mês</small></button>
      </div>
      <div class="toolbar"><input type="search" data-search="quotes" placeholder="⌕ Buscar por cliente, número, título ou produto" value="${esc(ui.search.quotes || '')}"></div>
      <div class="qchips">${chips.map(([k, l, n]) => `<button data-act="quote-filter" data-f="${k}" class="${f === k ? 'sel' : ''}">${l} <span>${n}</span></button>`).join('')}</div>
      <div class="card"><div class="table-wrap"><table class="table responsive"><thead><tr><th>Nº</th><th>Cliente</th><th>Itens</th><th>Data</th><th>Válido até</th><th class="right">Total</th><th>Situação</th><th></th></tr></thead><tbody>
      ${list.map(x => { const st = quoteStatus(x), c = find('clients', x.clientId) || {}, until = C.shift(x.date, Number(x.validDays) || 15), prods = [...new Set((x.items || []).map(i => i.product).filter(Boolean))].join(', ');
        return `<tr class="click" data-act="quote-edit" data-id="${x.id}"><td><b>${String(x.number).padStart(3, '0')}</b></td><td><b>${esc(clientName(x.clientId))}</b>${x.contact ? `<small class="muted" style="display:block">${esc(x.contact)}</small>` : ''}${byLine(x)}</td>
          <td data-l="Itens">${x.title && x.title !== 'Orçamento' ? `<b class="qtitle">${esc(x.title)}</b>` : ''}<span${x.title && x.title !== 'Orçamento' ? ' class="muted"' : ''} style="display:block">${esc(prods || '—')}</span><small class="muted" style="display:block">${C.piecesOf(x.items)} peças</small></td><td data-l="Data">${C.br(x.date)}</td><td data-l="Válido até" class="${st === 'vencido' ? 'late-txt' : ''}">${C.br(until)}</td>
          <td class="right nowrap"><b>${C.brl(C.itemsTotal(x.items))}</b></td><td>${QUOTE_TAG[st]}</td>
          <td><div class="qacts"><button class="small" data-act="quote-edit" data-id="${x.id}">✎ Editar</button><button class="small" data-act="quote-pdf" data-id="${x.id}">🖼 Imagem</button><button class="small" data-act="quote-dup" data-id="${x.id}" title="Fazer outro igual">Duplicar</button>
            ${st === 'aprovado' && x.orderId ? `<button class="small" data-act="quote-order" data-id="${x.id}">Ver pedido</button>` : `<button class="small btn-ok" data-act="quote-approve" data-id="${x.id}">✓ Aprovar</button>`}<button class="small primary" data-act="quote-os" data-id="${x.id}">▤ Ordem de serviço</button><button class="small btn-del" data-act="quote-del" data-id="${x.id}" title="Excluir orçamento" aria-label="Excluir orçamento"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button></div></td></tr>`; }).join('')}
      </tbody></table></div>${list.length ? '' : `<div class="empty">${all.length ? 'Nenhum orçamento neste filtro.' : 'Nenhum orçamento ainda. Clique em “＋ Orçamento”.'}</div>`}</div>`;
  }
  function duplicateQuote(id) {
    const q = find('quotes', id); if (!q) return;
    const s = get('settings'), copy = { ...JSON.parse(JSON.stringify(q)), id: C.uid('orc'), number: C.nextNumber(get('quotes')), date: today(), validDays: s.quoteValidity, status: 'aberto', createdAt: new Date().toISOString() };
    delete copy.orderId; delete copy.updatedAt;
    upsert('quotes', copy); toast(`Orçamento ${String(copy.number).padStart(3, '0')} criado (cópia do ${String(q.number).padStart(3, '0')}).`); render(); openQuote(copy.id);
  }
  function setQuoteStatus(id, status) { const q = find('quotes', id); if (!q) return; q.status = status; q.updatedAt = new Date().toISOString(); upsert('quotes', q); render(); toast(status === 'recusado' ? 'Marcado como recusado.' : 'Orçamento reaberto.'); }
  function quoteWhatsApp(id) {
    const q = find('quotes', id); if (!q) return; const c = find('clients', q.clientId) || {}, co = get('company');
    const until = C.shift(q.date, Number(q.validDays) || 15), lines = (q.items || []).map(i => `• ${C.qtyOf(i.qty)}x ${i.product}${i.size ? ' (' + i.size + ')' : ''} — ${C.brl(i.unit)} cada`).join('\n');
    const text = `Olá, ${(c.name || '').split(' ')[0] || 'tudo bem'}! Segue o orçamento nº ${String(q.number).padStart(3, '0')} da ${co.name || app.name}:\n\n${lines}\n\n*Total: ${C.brl(C.itemsTotal(q.items))}*${q.deadline ? `\nPrazo: ${q.deadline}` : ''}${q.payment ? `\nPagamento: ${q.payment}` : ''}\nVálido até ${C.br(until)}.\n\nQualquer dúvida, é só chamar!`;
    const url = waLink(c.phone, text); if (url) window.open(url, '_blank', 'noopener');
  }

  function openQuote(id) {
    const s = get('settings'), existing = id ? find('quotes', id) : null;
    const qd = existing || { id: C.uid('orc'), number: C.nextNumber(get('quotes')), date: today(), validDays: s.quoteValidity, items: [], notes: '', status: 'aberto', title: '', contact: '' };
    const models = [...new Set(get('products').filter(p => p.active !== false).map(p => p.name).concat(D.osModels || [], get('quotes').flatMap(x => (x.items || []).map(i => i.product))).filter(Boolean))];
    const m = modal({ title: existing ? `Orçamento ${String(qd.number).padStart(3, '0')}${qd.createdBy ? ' · feito por ' + qd.createdBy : ''}` : 'Novo orçamento', wide: true, draft: 'orcamento-' + (existing ? qd.id : 'novo'), reopen: () => openQuote(id),
      body: `<form class="form" data-form>${clientField(qd.clientId, 'producao')}<label>Data<input type="date" data-f="date" value="${qd.date}" required></label><label>Validade (dias)<input type="number" min="1" data-f="validDays" value="${qd.validDays}"></label>
        <label>Contato<input data-f="contact" value="${esc(qd.contact || '')}" placeholder="Com quem você fala (ex.: Juarez)"></label>
        <label>Título (opcional)<input data-f="title" value="${esc(qd.title && qd.title !== 'Orçamento' ? qd.title : '')}" placeholder="Ex.: Uniformes da equipe 2027"></label>
        <div class="wide qart"><span class="qart-l">Fotos da arte <small class="muted">(opcional, até ${MAX_PHOTOS})</small></span>${galleryHtml(imgsOf(qd).length ? imgsOf(qd) : [((qd.items || []).find(i => i.img) || {}).img].filter(Boolean))}</div>
        <h3>Itens <small class="muted" style="font-weight:500">· o total de cada linha e o total geral são calculados sozinhos</small></h3>${itemsEditor(qd.items, true)}
        <label class="wide">Observações (opcional)<textarea data-f="notes" rows="2" placeholder="Ex.: arte inclusa, frete por conta do cliente…">${esc(qd.notes)}</textarea></label>
        <p class="hint wide">Prazo de entrega e forma de pagamento entram sozinhos no orçamento. Para mudar, vá em Configurações › Produção.</p>
        <datalist id="qSizes">${['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', '2', '4', '6', '8', '10', '12', '14', '16', 'Único'].map(v => `<option value="${v}">`).join('')}</datalist><datalist id="qModels">${['Matriz bordado'].concat(models.filter(v => v.toLowerCase() !== 'matriz bordado')).map(v => `<option value="${esc(v)}">`).join('')}</datalist></form>`,
      footer: `${existing && qd.status !== 'recusado' && qd.status !== 'aprovado' ? '<button class="danger" data-x="del">✕ Cancelar orçamento</button>' : ''}${qd.status === 'aprovado' && qd.orderId && find('orders', qd.orderId) ? '<button data-x="approve">Ver pedido</button>' : '<button class="btn-ok" data-x="approve">✓ Aprovar orçamento</button>'}<button data-x="to-os">▤ Ordem de serviço</button><button data-x="save">Salvar</button><button class="primary" data-x="pdf">Salvar e gerar imagem</button>` });
    bindClientField(m); bindItems(m);
    const save = () => {
      try {
        const clientId = readClient(m, 'producao'), items = validItems(readItems(m));
        Object.assign(qd, { clientId, items, date: C.iso(m.q('[data-f=date]').value) || today(), validDays: Math.max(1, Number(m.q('[data-f=validDays]').value) || 15), notes: m.q('[data-f=notes]').value.trim(), title: m.q('[data-f=title]').value.trim(), contact: m.q('[data-f=contact]').value.trim(), imgs: readGal(m.q('.qart [data-gal]')), img: readGal(m.q('.qart [data-gal]'))[0] || '', updatedAt: new Date().toISOString() });
        upsert('quotes', qd); return true;
      } catch (e) { toast(e.message); return false; }
    };
    m.q('[data-x=save]').onclick = () => { if (save()) { m.clearDraft(); m.close(); render(); toast('Orçamento salvo.'); } };
    m.q('[data-x=pdf]').onclick = () => { if (save()) { m.clearDraft(); m.close(); render(); quotePdf(qd.id); } };
    m.q('[data-x=approve]').onclick = () => { if (save()) { m.clearDraft(); m.close(); approveQuote(qd.id); } };
    m.q('[data-x=to-os]').onclick = () => { if (save()) { m.clearDraft(); m.close(); render(); quoteToOS(qd.id); } };
    // orçamento nunca é apagado: "cancelar" só muda a situação (fica em Recusados / cancelados e pode ser reaberto)
    if (m.q('[data-x=del]')) m.q('[data-x=del]').onclick = async () => { if (await confirmBox('Cancelar este orçamento? Ele não é apagado: fica guardado em "Recusados / cancelados" e pode ser reaberto quando quiser.', 'Cancelar orçamento')) { m.clearDraft(); const q = find('quotes', qd.id); if (q) { q.status = 'recusado'; q.updatedAt = new Date().toISOString(); upsert('quotes', q); } m.close(); render(); toast('Orçamento cancelado (continua guardado).'); } };
  }
  // Orçamento → Ordem de serviço: abre a OS já preenchida (dá para mudar tudo antes de salvar).
  function quoteOSData(q) {
    const pieces = [], byKey = {};
    (q.items || []).filter(it => C.isPiece(it)).forEach(it => { // matriz de bordado não vai para a produção
      const key = [it.product || '', it.color || '', it.unit || 0].join('|');
      let p = byKey[key];
      if (!p) { p = byKey[key] = { model: it.product || '', fabric: '', color: it.color || '', details: '', unit: it.unit || 0, img: '', sizes: {}, kids: false }; pieces.push(p); }
      const sz = (it.size || 'Único').trim().toUpperCase(), n = Math.max(0, Math.floor(Number(it.qty) || 0));
      if (n) p.sizes[sz] = (p.sizes[sz] || 0) + n;
    });
    pieces.forEach(p => { p.kids = OS_SIZES_KIDS.some(k => p.sizes[k] > 0); });
    const qi = imgsOf(q); if (qi.length && pieces[0]) { pieces[0].imgs = qi; pieces[0].img = qi[0]; }
    return { clientId: q.clientId, contact: q.contact || '', pieces: pieces.length ? pieces : [{}], notes: [q.title, q.notes].filter(Boolean).join(' · '), quoteId: q.id };
  }
  // Botão "Ordem de serviço" do orçamento: cria (ou atualiza) a OS sozinho e já abre as folhas dos setores.
  // Para mudar algo, é só usar "Editar OS" na tela de impressão (ou abrir pela aba Ordens de serviço).
  // Cria (ou atualiza) a OS a partir dos dados (de um orçamento ou de um pedido) e já abre as folhas dos setores.
  // OS que sumiram mas ainda são apontadas por um pedido ou orçamento (osId): refaz a partir deles
  function lostOS() {
    const have = new Set(get('os').map(o => o.id)), seen = new Set(), out = [];
    get('orders').forEach(o => { if (o.osId && !have.has(o.osId) && !seen.has(o.osId)) { seen.add(o.osId); out.push({ id: o.osId, order: o, quote: o.quoteId && find('quotes', o.quoteId) }); } });
    get('quotes').forEach(q => { if (q.osId && !have.has(q.osId) && !seen.has(q.osId)) { seen.add(q.osId); const ord = q.orderId && find('orders', q.orderId); out.push({ id: q.osId, order: ord, quote: q }); } });
    return out;
  }
  function recoverLostOS() {
    const lost = lostOS(); if (!lost.length) return 0;
    const s = get('settings'), list = get('os');
    lost.forEach(l => {
      const src = l.order || l.quote, q = l.quote;
      const oi = imgsOf(l.order || {}).length ? imgsOf(l.order) : imgsOf(q || {});
      const d = quoteOSData({ ...src, contact: (q && q.contact) || src.contact || '', imgs: oi, img: oi[0] || '', title: (q && q.title) || '', notes: '', id: q ? q.id : undefined });
      if (!q) delete d.quoteId;
      const o = { id: l.id, number: src.number || C.nextNumber(list), date: src.date || today(), due: src.due || C.defaultDue(today(), s.dueDays, s.holidays), status: l.order && l.order.deliveredAt ? 'entregue' : 'aberta', phone: '', showPrices: false, createdAt: new Date().toISOString(), recovered: true, ...d, ...(l.order ? { orderId: l.order.id } : {}) };
      list.unshift(o);
    });
    put('os', list); return lost.length;
  }
  function makeOS(d, old, link) {
    const s = get('settings');
    let o;
    if (old) {
      d.pieces.forEach(p => { const was = (old.pieces || []).find(x => (x.model || '').toLowerCase() === (p.model || '').toLowerCase() && (x.color || '').toLowerCase() === (p.color || '').toLowerCase()); if (was) { p.fabric = p.fabric || was.fabric || ''; p.details = was.details || ''; if (!imgsOf(p).length && imgsOf(was).length) { p.imgs = imgsOf(was); p.img = p.imgs[0]; } } });
      o = { ...old, ...d, contact: d.contact || old.contact || '', quoteId: d.quoteId || old.quoteId, notes: old.notes || d.notes, updatedAt: new Date().toISOString() };
    } else {
      o = { id: C.uid('os'), number: C.nextNumber(get('os')), date: today(), due: C.defaultDue(today(), s.dueDays, s.holidays), status: 'aberta', phone: '', showPrices: false, createdAt: new Date().toISOString(), ...d };
    }
    Object.assign(o, link || {});
    upsert('os', o); render();
    toast(old ? `OS ${osNum(o.number)} atualizada.` : `OS ${osNum(o.number)} criada.`);
    osPdf(o.id);
    return o;
  }
  function quoteToOS(id) {
    const q = find('quotes', id); if (!q) return;
    const o = makeOS(quoteOSData(q), q.osId && find('os', q.osId));
    q.osId = o.id; upsert('quotes', q);
  }
  function orderToOS(id) {
    const ord = find('orders', id); if (!ord) return;
    const q = ord.quoteId && find('quotes', ord.quoteId);
    const old = (ord.osId && find('os', ord.osId)) || (q && q.osId && find('os', q.osId)) || get('os').find(x => x.orderId === ord.id);
    const oi = imgsOf(ord).length ? imgsOf(ord) : imgsOf(q);
    const d = quoteOSData({ ...ord, contact: (q && q.contact) || '', imgs: oi, img: oi[0] || '', title: '', notes: '', id: q ? q.id : undefined });
    if (!q) delete d.quoteId;
    const o = makeOS(d, old, { orderId: ord.id });
    ord.osId = o.id; upsert('orders', ord);
    if (q && q.osId !== o.id) { q.osId = o.id; upsert('quotes', q); }
  }
  function quotePdf(id) { const q = find('quotes', id); if (q) window.CamomilaPDF.quote(q, { client: find('clients', q.clientId), company: get('company'), settings: get('settings') }); }
  function approveQuote(id) {
    const q = find('quotes', id); if (!q) return;
    if (q.orderId && find('orders', q.orderId)) { openOrder(q.orderId); return; }
    const s = get('settings'), t = today();
    const order = { id: C.uid('ped'), number: C.nextNumber(get('orders')), clientId: q.clientId, date: t, due: C.defaultDue(t, s.dueDays, s.holidays), dueManual: false, items: q.items.map(({ img, ...x }) => ({ ...x })), stageId: get('stages')[0]?.id, notes: q.notes, quoteId: q.id, createdAt: new Date().toISOString() };
    upsert('orders', order); q.status = 'aprovado'; q.orderId = order.id; upsert('quotes', q);
    toast(`Orçamento aprovado: pedido #${order.number} criado.`); render(); openOrder(order.id);
  }

  function openOrder(id) {
    const s = get('settings'), existing = id ? find('orders', id) : null, stages = get('stages');
    const o = existing || { id: C.uid('ped'), number: C.nextNumber(get('orders')), date: today(), due: C.defaultDue(today(), s.dueDays, s.holidays), dueManual: false, items: [], stageId: stages[0]?.id, notes: '', createdAt: new Date().toISOString() };
    const pays = existing ? C.paymentsFor('order', o.id, get('payments')) : [];
    const total = C.orderTotal(o), paid = C.paidSum(pays);
    const payBox = existing ? `<h3>Pagamento</h3><div class="wide"><div class="total"><span>Pago ${C.brl(paid)} de ${C.brl(total)} ${pill(C.paymentStatus(total, pays))}</span><b>Falta ${C.brl(Math.max(0, total - paid))}</b></div>
        <div class="list" style="margin-top:8px">${pays.map(p => `<div class="row"><div><b>${C.brl(p.amount)}</b> <small>${C.br(p.date)} · ${methodLabel(p.method, p.parcels)}${p.kind === 'entrada' ? ' · entrada' : ''}</small></div><button type="button" class="small danger" data-x="pay-del" data-id="${p.id}">✕</button></div>`).join('')}</div>
        <div class="actions" style="margin-top:8px"><button type="button" class="small primary" data-x="pay">＋ Registrar pagamento</button></div></div>`
      : `<h3>Entrada (opcional)</h3><label>Valor da entrada<input data-f="entry" inputmode="decimal" placeholder="0,00"></label><label>Forma<select data-f="entryMethod">${methodOptions()}</select></label>`;
    const m = modal({ title: existing ? `Pedido #${o.number}${o.createdBy ? ' · feito por ' + o.createdBy : ''}` : 'Novo pedido', wide: true, draft: 'pedido-' + (existing ? o.id : 'novo'), reopen: () => openOrder(id),
      body: `<form class="form" data-form>${clientField(o.clientId, 'producao')}<label>Data do pedido<input type="date" data-f="date" value="${o.date}" required></label><label>Prazo de entrega <span class="hint">(${s.dueDays} dias úteis; pode mudar)</span><input type="date" data-f="due" value="${o.due || ''}"></label>
        <label class="wide">Etapa<select data-f="stage">${stages.map(x => `<option value="${x.id}" ${x.id === o.stageId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <h3>Itens</h3>${itemsEditor(o.items)}<div class="wide qart"><span class="qart-l">Fotos da arte <small class="muted">(opcional, até ${MAX_PHOTOS})</small></span>${galleryHtml(imgsOf(o).length ? imgsOf(o) : imgsOf(o.quoteId && find('quotes', o.quoteId)))}</div><label class="wide">Observações<textarea data-f="notes" rows="2">${esc(o.notes)}</textarea></label>${payBox}</form>`,
      footer: `${existing ? '<button class="danger" data-x="del">Excluir</button>' : ''}<button data-x="cancel">Cancelar</button><button data-x="to-os">▤ Ordem de serviço</button><button class="primary" data-x="save">Salvar pedido</button>` });
    bindClientField(m); bindItems(m);
    let dueManual = !!o.dueManual;
    m.q('[data-f=due]').addEventListener('input', () => { dueManual = true; });
    m.q('[data-f=date]').addEventListener('change', e => { if (!dueManual) m.q('[data-f=due]').value = C.defaultDue(e.target.value, s.dueDays, s.holidays); });
    const doSave = () => {
      const clientId = readClient(m, 'producao'), items = validItems(readItems(m));
      const last = stages[stages.length - 1], stageId = m.q('[data-f=stage]').value;
      Object.assign(o, { clientId, items, date: C.iso(m.q('[data-f=date]').value) || today(), due: C.iso(m.q('[data-f=due]').value), dueManual, stageId, notes: m.q('[data-f=notes]').value.trim(), imgs: readGal(m.q('.qart [data-gal]')), img: readGal(m.q('.qart [data-gal]'))[0] || '', updatedAt: new Date().toISOString() });
      o.deliveredAt = last && stageId === last.id ? (o.deliveredAt || today()) : null;
      upsert('orders', o);
      if (!existing) {
        const entry = C.parseMoney(m.q('[data-f=entry]').value);
        if (entry > 0) addPayments([{ refType: 'order', refId: o.id, clientId, amount: Math.min(entry, C.orderTotal(o)), method: m.q('[data-f=entryMethod]').value, kind: 'entrada', date: o.date }]);
      }
    };
    m.q('[data-x=save]').onclick = () => { try { doSave(); m.clearDraft(); m.close(); render(); toast('Pedido salvo.'); } catch (e) { toast(e.message); } };
    m.q('[data-x=to-os]').onclick = () => { try { doSave(); } catch (e) { return toast(e.message); } m.clearDraft(); m.close(); orderToOS(o.id); };
    m.q('[data-x=cancel]').onclick = m.close;
    if (existing) {
      m.q('[data-x=del]').onclick = async () => { if (await deleteOrder(o.id)) { m.clearDraft(); m.close(); render(); } };
      m.q('[data-x=pay]').onclick = () => { try { doSave(); } catch (e) { return toast(e.message); } m.clearDraft(); m.close(); openPayment({ clientId: o.clientId, refType: 'order', refId: o.id, after: () => openOrder(o.id) }); };
      m.qa('[data-x=pay-del]').forEach(b => b.onclick = async () => { if (await confirmBox('Apagar este pagamento?')) { removeById('payments', b.dataset.id); m.close(); openOrder(o.id); } });
    }
  }

  // ======================= Pagamentos =======================
  const METHODS = [['pix', 'Pix'], ['cartao', 'Cartão'], ['dinheiro', 'Dinheiro'], ['parcelado', 'Parcelado']];
  // Parcelado: escolhe 2x a 12x na mesma lista (valor "parcelado:3"); fica guardado como method 'parcelado' + parcels 3.
  const methodLabel = (k, n) => k === 'parcelado' ? `Parcelado${n ? ' ' + n + 'x' : ''}` : (METHODS.find(m => m[0] === k) || [, k || '—'])[1];
  const methodOptions = (sel = 'pix') => METHODS.filter(m => m[0] !== 'parcelado').map(([k, l]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${l}</option>`).join('')
    + `<optgroup label="Parcelado">${[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => `<option value="parcelado:${n}">Parcelado ${n}x</option>`).join('')}</optgroup>`;
  function addPayments(list) { const all = get('payments'); list.forEach(p => { const m = /^parcelado:(\d+)$/.exec(p.method || ''); if (m) p = { ...p, method: 'parcelado', parcels: Number(m[1]) }; all.unshift({ id: C.uid('pag'), createdAt: new Date().toISOString(), ...p, amount: C.round2(p.amount) }); }); put('payments', all); }

  function openPayment({ clientId = '', refType = '', refId = '', after, area } = {}) {
    area = area || (refType === 'job' ? 'terceirizacao' : refType === 'order' ? 'producao' : ui.area);
    const accountsOf = () => C.accounts(C.areaState(state(), area));
    const m = modal({ title: 'Registrar pagamento',
      body: `<form class="form"><p class="wide hint" style="margin:0">Área: <b class="accent">${AREA[area].label}</b></p>${clientField(clientId, area)}<label class="wide">De qual ${area === 'producao' ? 'pedido' : 'serviço'}<select data-f="acc"></select></label>
        <label>Valor<input data-f="amount" inputmode="decimal" placeholder="0,00" required></label><label>Data<input type="date" data-f="date" value="${today()}"></label>
        <label>Forma<select data-f="method">${methodOptions()}</select></label><label>Tipo<select data-f="kind"><option value="pagamento">Pagamento</option><option value="entrada">Entrada (sinal)</option></select></label>
        <div class="wide hint" data-info></div></form>`,
      footer: `<button data-x="cancel">Cancelar</button><button class="primary" data-x="save">Registrar</button>` });
    bindClientField(m);
    const fill = () => {
      const cid = m.q('[data-client-select]').value;
      const open = accountsOf().filter(a => a.clientId === cid && (a.owed > 0 || (a.type === refType && a.id === refId)));
      const opts = open.map(a => `<option value="${a.type}|${a.id}" ${a.type === refType && a.id === refId ? 'selected' : ''}>${esc(a.label)} · ${C.br(a.date)} · falta ${C.brl(a.owed)}</option>`).join('');
      m.q('[data-f=acc]').innerHTML = (open.length > 1 ? '<option value="auto">Abater dos mais antigos primeiro</option>' : '') + (opts || '<option value="">Nada em aberto para este cliente</option>');
      if (refType && refId) m.q('[data-f=acc]').value = `${refType}|${refId}`;
      const owed = open.reduce((a, x) => a + x.owed, 0);
      m.q('[data-info]').textContent = cid && cid !== '__new' ? `Este cliente deve ${C.brl(owed)} em ${AREA[area].label.toLowerCase()}.` : '';
      const sel = m.q('[data-f=acc]').value, one = open.find(a => `${a.type}|${a.id}` === sel);
      if (!m.q('[data-f=amount]').value && one) m.q('[data-f=amount]').value = C.moneyInput(one.owed);
    };
    m.q('[data-client-select]').addEventListener('change', () => { m.q('[data-f=amount]').value = ''; fill(); });
    m.q('[data-f=acc]').addEventListener('change', () => { m.q('[data-f=amount]').value = ''; fill(); });
    fill();
    m.q('[data-x=cancel]').onclick = () => { m.close(); after && after(); };
    m.q('[data-x=save]').onclick = () => {
      try {
        const cid = readClient(m, area), amount = C.parseMoney(m.q('[data-f=amount]').value), acc = m.q('[data-f=acc]').value;
        if (amount <= 0) throw new Error('Digite o valor recebido.');
        if (!acc) throw new Error('Este cliente não tem nada em aberto.');
        const base = { clientId: cid, method: m.q('[data-f=method]').value, kind: m.q('[data-f=kind]').value, date: C.iso(m.q('[data-f=date]').value) || today() };
        const list = [];
        if (acc === 'auto') {
          let left = C.cents(amount);
          for (const a of accountsOf().filter(a => a.clientId === cid && a.owed > 0).sort((x, y) => (x.date || '').localeCompare(y.date || ''))) {
            if (left <= 0) break; const part = Math.min(left, C.cents(a.owed)); list.push({ ...base, refType: a.type, refId: a.id, amount: C.fromCents(part) }); left -= part;
          }
          if (left > 0) throw new Error(`O valor passa do que o cliente deve (sobram ${C.brl(C.fromCents(left))}).`);
        } else { const [t, id] = acc.split('|'); list.push({ ...base, refType: t, refId: id, amount }); }
        addPayments(list); m.close(); render(); toast('Pagamento registrado.'); after && after();
      } catch (e) { toast(e.message); }
    };
  }

  // ======================= Terceirização =======================
  const JOB_STATUS = ['recebido', 'em produção', 'pronto', 'entregue'];
  const jobStatusLabel = s => s.charAt(0).toUpperCase() + s.slice(1);
  function setJobStatus(j, status) {
    j.status = status; const t = today();
    if (status === 'pronto' || status === 'entregue') j.doneAt = j.doneAt || t; else j.doneAt = null;
    j.deliveredAt = status === 'entregue' ? (j.deliveredAt || t) : null;
    j.updatedAt = new Date().toISOString();
  }
  function renderJobs(el) {
    const s = state(), q = (ui.search.jobs || '').toLowerCase(), f = ui.search.jobsFilter || 'abertos', pf = ui.search.jobsPay || '';
    let list = s.jobs.filter(j => f === 'todos' || (f === 'abertos' ? !C.jobDone(j) : C.jobDone(j)));
    if (q) list = list.filter(j => (clientName(j.clientId) + ' ' + j.number + ' ' + (j.lines || []).map(l => l.name).join(' ')).toLowerCase().includes(q));
    const rows = list.map(j => ({ j, total: C.jobTotal(j), st: C.paymentStatus(C.jobTotal(j), C.paymentsFor('job', j.id, s.payments)) })).filter(r => !pf || r.st === pf)
      .sort((a, b) => (a.j.due || '9').localeCompare(b.j.due || '9'));
    const pieces = list.filter(j => !C.jobDone(j)).reduce((a, j) => a + C.piecesOf(j.lines), 0);
    el.innerHTML = `<div class="heading"><div><h1>Serviços</h1><div class="muted">O que empresas e designers mandam: quem mandou, o que foi feito, quanto pagou e quanto deve.</div></div><div class="actions"><button data-act="cfg-tab" data-tab="servicos">Serviços e preços</button><button class="primary" data-act="job-new">＋ Lançar serviço</button></div></div>
      <div class="toolbar"><input type="search" data-search="jobs" placeholder="⌕ Buscar cliente, número ou serviço" value="${esc(ui.search.jobs || '')}"><select data-search="jobsFilter"><option value="abertos">Em aberto</option><option value="entregues">Entregues</option><option value="todos">Todos</option></select><select data-search="jobsPay"><option value="">Qualquer pagamento</option>${Object.entries(C.paymentLabel).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
      ${f === 'abertos' ? `<div class="notice" style="margin-bottom:12px"><b>${pieces} peças</b> de terceirização em aberto.</div>` : ''}
      <div class="card"><div class="table-wrap"><table class="table responsive"><thead><tr><th>#</th><th>Cliente</th><th>Serviços</th><th>Prazo</th><th>Situação</th><th class="right">Total</th><th>Pagamento</th></tr></thead><tbody>
      ${rows.map(({ j, total, st }) => `<tr class="click" data-act="job-open" data-id="${j.id}"><td>#${j.number}</td><td><b>${esc(clientName(j.clientId))}</b></td><td data-l="Serviços">${esc((j.lines || []).map(l => `${l.name} ${C.qtyOf(l.qty)}`).join(' + '))}</td><td>${dueTag(j.due, C.jobDone(j))}</td>
        <td><select class="small" data-change="job-status" data-id="${j.id}" style="width:auto">${JOB_STATUS.map(x => `<option value="${x}" ${x === j.status ? 'selected' : ''}>${jobStatusLabel(x)}</option>`).join('')}</select></td><td class="right nowrap">${C.brl(total)}</td><td>${pill(st)}</td></tr>`).join('')}
      </tbody></table></div>${rows.length ? '' : '<div class="empty">Nenhum serviço aqui.</div>'}</div>`;
    el.querySelector('[data-search=jobsFilter]').value = f; el.querySelector('[data-search=jobsPay]').value = pf;
    el.querySelectorAll('[data-change=job-status]').forEach(s2 => s2.addEventListener('click', e => e.stopPropagation()));
  }
  function lastPriceFor(clientId, serviceId) {
    for (const j of get('jobs').filter(j => j.clientId === clientId).sort((a, b) => (b.date || '').localeCompare(a.date || ''))) { const l = (j.lines || []).find(x => x.serviceId === serviceId); if (l) return l.price; }
    const s = find('services', serviceId); return s ? s.price : 0;
  }
  function jobLine(l = {}) {
    const svcs = get('services').filter(s => s.active !== false || s.id === l.serviceId);
    return `<div class="line j" data-line><label>Serviço<select data-f="service" required><option value="">Escolha…</option>${svcs.map(s => `<option value="${s.id}" ${s.id === l.serviceId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label><label>Peças<input data-f="qty" type="number" min="1" inputmode="numeric" value="${esc(l.qty || '')}" required></label><label>Valor por peça<input data-f="price" inputmode="decimal" value="${l.price != null && l.price !== '' ? C.moneyInput(l.price) : ''}" placeholder="0,00"></label><span class="sub" data-sub></span><button type="button" class="small danger" data-x="rm" aria-label="Remover">✕</button></div>`;
  }
  function openJob(id) {
    const s = get('settings'), existing = id ? find('jobs', id) : null;
    const j = existing || { id: C.uid('ter'), number: C.nextNumber(get('jobs')), date: today(), due: C.defaultDue(today(), s.jobDueDays, s.holidays), lines: [], status: 'recebido', notes: '', createdAt: new Date().toISOString() };
    const pays = existing ? C.paymentsFor('job', j.id, get('payments')) : [];
    const total = C.jobTotal(j), paid = C.paidSum(pays);
    const payBox = existing ? `<h3>Pagamento</h3><div class="wide"><div class="total"><span>Pago ${C.brl(paid)} de ${C.brl(total)} ${pill(C.paymentStatus(total, pays))}</span><b>Falta ${C.brl(Math.max(0, total - paid))}</b></div>
        <div class="list" style="margin-top:8px">${pays.map(p => `<div class="row"><div><b>${C.brl(p.amount)}</b> <small>${C.br(p.date)} · ${methodLabel(p.method, p.parcels)}${p.kind === 'entrada' ? ' · entrada' : ''}</small></div><button type="button" class="small danger" data-x="pay-del" data-id="${p.id}">✕</button></div>`).join('')}</div>
        <div class="actions" style="margin-top:8px"><button type="button" class="small primary" data-x="pay">＋ Registrar pagamento</button></div></div>`
      : `<h3>Pagamento agora (opcional)</h3><label>Situação<select data-f="payNow"><option value="sem">Sem pagamento</option><option value="entrada">Entrada</option><option value="total">Pago total</option></select></label><label>Forma<select data-f="payMethod">${methodOptions()}</select></label><label class="wide hidden" data-entry>Valor da entrada<input data-f="entry" inputmode="decimal" placeholder="0,00"></label>`;
    const m = modal({ title: existing ? `Terceirização #${j.number}` : 'Lançar serviço terceirizado', wide: true,
      body: `<form class="form">${clientField(j.clientId, 'terceirizacao')}<label>Data de entrada<input type="date" data-f="date" value="${j.date}" required></label><label>Prazo<input type="date" data-f="due" value="${j.due || ''}"></label>
        <label class="wide">Situação<select data-f="status">${JOB_STATUS.map(x => `<option value="${x}" ${x === j.status ? 'selected' : ''}>${jobStatusLabel(x)}</option>`).join('')}</select></label>
        <h3>Serviços feitos</h3><div class="wide"><div class="lines" data-lines>${(j.lines.length ? j.lines : [{}]).map(jobLine).join('')}</div><div class="actions" style="margin-top:8px"><button type="button" class="small" data-x="add">＋ Outro serviço</button></div><p class="hint">O valor por peça vem do preço padrão (ou do último preço usado para este cliente) e pode ser mudado.</p></div>
        <div class="wide total"><span>Total <small class="muted" data-pieces></small></span><b data-total></b></div><label class="wide">Observações<textarea data-f="notes" rows="2">${esc(j.notes)}</textarea></label>${payBox}</form>`,
      footer: `${existing ? '<button class="danger" data-x="del">Excluir</button><button data-x="label">Etiqueta</button>' : ''}<button data-x="cancel">Cancelar</button><button class="primary" data-x="save">Salvar</button>` });
    bindClientField(m);
    const readLines = () => m.qa('[data-line]').map(r => { const sid = r.querySelector('[data-f=service]').value, svc = find('services', sid); return { serviceId: sid, name: svc ? svc.name : '', qty: C.qtyOf(r.querySelector('[data-f=qty]').value), price: C.parseMoney(r.querySelector('[data-f=price]').value) }; }).filter(l => l.serviceId || l.qty);
    const upd = () => { m.qa('[data-line]').forEach(r => { r.querySelector('[data-sub]').textContent = C.brl(C.qtyOf(r.querySelector('[data-f=qty]').value) * C.parseMoney(r.querySelector('[data-f=price]').value)); }); const ls = readLines(); m.q('[data-total]').textContent = C.brl(C.linesTotal(ls)); m.q('[data-pieces]').textContent = `· ${C.piecesOf(ls)} peças`; };
    m.el.addEventListener('input', e => { if (e.target.closest('[data-line]')) upd(); });
    m.el.addEventListener('change', e => {
      if (e.target.matches('[data-f=service]')) { const cid = m.q('[data-client-select]').value; e.target.closest('[data-line]').querySelector('[data-f=price]').value = C.moneyInput(lastPriceFor(cid, e.target.value)); upd(); }
      if (e.target.matches('[data-f=payNow]')) m.q('[data-entry]').classList.toggle('hidden', e.target.value !== 'entrada');
    });
    m.el.addEventListener('click', e => {
      if (e.target.matches('[data-x=add]')) { m.q('[data-lines]').insertAdjacentHTML('beforeend', jobLine()); upd(); }
      if (e.target.matches('[data-x=rm]')) { if (m.qa('[data-line]').length > 1) e.target.closest('[data-line]').remove(); upd(); }
    });
    upd();
    const doSave = () => {
      const clientId = readClient(m, 'terceirizacao'), lines = readLines();
      if (!lines.length) throw new Error('Adicione pelo menos um serviço.');
      for (const l of lines) { if (!l.serviceId) throw new Error('Escolha o serviço de cada linha.'); if (l.qty < 1) throw new Error(`Informe as peças de "${l.name}".`); }
      Object.assign(j, { clientId, lines, date: C.iso(m.q('[data-f=date]').value) || today(), due: C.iso(m.q('[data-f=due]').value), notes: m.q('[data-f=notes]').value.trim() });
      setJobStatus(j, m.q('[data-f=status]').value);
      upsert('jobs', j);
      if (!existing) {
        const mode = m.q('[data-f=payNow]').value, method = m.q('[data-f=payMethod]').value, tot = C.jobTotal(j);
        if (mode === 'total' && tot > 0) addPayments([{ refType: 'job', refId: j.id, clientId, amount: tot, method, kind: 'pagamento', date: j.date }]);
        if (mode === 'entrada') { const v = C.parseMoney(m.q('[data-f=entry]').value); if (v > 0) addPayments([{ refType: 'job', refId: j.id, clientId, amount: Math.min(v, tot), method, kind: 'entrada', date: j.date }]); }
      }
    };
    m.q('[data-x=save]').onclick = () => { try { doSave(); m.close(); render(); toast('Serviço salvo.'); } catch (e) { toast(e.message); } };
    m.q('[data-x=cancel]').onclick = m.close;
    if (existing) {
      m.q('[data-x=label]').onclick = () => { try { doSave(); } catch (e) { return toast(e.message); } jobLabel(j.id); };
      m.q('[data-x=del]').onclick = async () => { if (await confirmBox('Excluir este serviço e os pagamentos dele?')) { removeById('jobs', j.id); put('payments', get('payments').filter(p => !(p.refType === 'job' && p.refId === j.id))); m.close(); render(); } };
      m.q('[data-x=pay]').onclick = () => { try { doSave(); } catch (e) { return toast(e.message); } m.clearDraft(); m.close(); openPayment({ clientId: j.clientId, refType: 'job', refId: j.id, after: () => openJob(j.id) }); };
      m.qa('[data-x=pay-del]').forEach(b => b.onclick = async () => { if (await confirmBox('Apagar este pagamento?')) { removeById('payments', b.dataset.id); m.close(); openJob(j.id); } });
    }
  }
  function jobLabel(id) { const j = find('jobs', id); if (j) window.CamomilaPDF.label(j, { client: find('clients', j.clientId), company: get('company') }); }

  // ======================= Clientes =======================
  function renderClients(el) {
    const prod = ui.area === 'producao', s = areaSt(), q = (ui.search.clients || '').toLowerCase(), rec = new Map(C.receivables(s).map(r => [r.clientId, r]));
    const count = new Map(); (prod ? get('orders') : s.jobs).forEach(x => count.set(x.clientId, (count.get(x.clientId) || 0) + 1));
    let list = clientsOf(ui.area).sort((a, b) => a.name.localeCompare(b.name));
    if (q) list = list.filter(c => (c.name + ' ' + c.phone + ' ' + (c.city || '') + ' ' + (c.email || '')).toLowerCase().includes(q));
    el.innerHTML = `<div class="heading"><div><h1>Clientes</h1><div class="muted">${prod ? 'Clientes finais da produção própria (WhatsApp e loja).' : 'Empresas e designers que mandam serviço para a terceirização.'} Toque para ver o histórico.</div></div><button class="primary" data-act="client-new">＋ Novo cliente</button></div>
      <div class="toolbar"><input type="search" data-search="clients" placeholder="⌕ Buscar nome, WhatsApp, cidade ou e-mail" value="${esc(ui.search.clients || '')}"></div>
      <div class="card"><div class="table-wrap"><table class="table responsive"><thead><tr><th>Cliente</th><th>WhatsApp</th><th>Cidade</th><th>E-mail</th><th>${prod ? 'Pedidos' : 'Serviços'}</th><th class="right">Deve</th><th class="right">Ações</th></tr></thead><tbody>
      ${list.map(c => { const r = rec.get(c.id); return `<tr class="click" data-act="client-open" data-id="${c.id}"><td><b>${esc(c.name)}</b></td><td data-l="WhatsApp" class="nowrap">${esc(c.phone || '—')}</td><td data-l="Cidade">${esc(c.city || '—')}</td><td data-l="E-mail">${c.email ? `<span class="cl-mail">${esc(c.email)}</span>` : '—'}</td><td data-l="${prod ? 'Pedidos' : 'Serviços'}">${count.get(c.id) || 0}</td><td class="right nowrap">${r ? `<b class="owed">${C.brl(r.owed)}</b>` : '—'}</td>
        <td><div class="qacts">${c.phone ? `<button class="small btn-wa" data-act="client-wa" data-id="${c.id}" title="Abrir conversa no WhatsApp"><svg class="ic-wa" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>WhatsApp</button><button class="small" data-act="client-copy" data-id="${c.id}" title="Copiar o número">Copiar número</button>` : ''}${prod ? `<button class="small" data-act="client-open" data-id="${c.id}" title="Ver os pedidos deste cliente">📋 Pedidos</button>` : ''}<button class="small" data-act="client-edit" data-id="${c.id}">✎ Editar</button><button class="small btn-del" data-act="client-del" data-id="${c.id}" title="Excluir cliente" aria-label="Excluir cliente"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button></div></td></tr>`; }).join('')}
      </tbody></table></div>${list.length ? '' : '<div class="empty">Nenhum cliente cadastrado.</div>'}</div>`;
  }
  function editClient(id, after) {
    const c = id ? find('clients', id) : { id: C.uid('cli'), name: '', phone: '', area: ui.area, city: '', notes: '', createdAt: new Date().toISOString() };
    const m = modal({ title: id ? 'Editar cliente' : `Novo cliente · ${AREA[ui.area].label}`, body: `<form class="form"><label class="wide">Nome<input data-f="name" value="${esc(c.name)}" required></label><label>WhatsApp<input data-f="phone" data-phone inputmode="tel" value="${esc(c.phone)}"></label><label>Cidade<input data-f="city" value="${esc(c.city || '')}"></label><label>E-mail<input data-f="email" type="email" value="${esc(c.email || '')}" placeholder="cliente@email.com"></label><label>CPF / CNPJ<input data-f="doc" value="${esc(c.doc || '')}"></label><label class="wide">Observações<textarea data-f="notes" rows="2">${esc(c.notes || '')}</textarea></label></form>`,
      footer: `${id ? '<button class="danger" data-x="del">Excluir</button>' : ''}<button data-x="cancel">Cancelar</button><button class="primary" data-x="save">Salvar</button>` });
    m.q('[data-x=cancel]').onclick = m.close;
    m.q('[data-x=save]').onclick = () => {
      const name = m.q('[data-f=name]').value.trim(); if (!name) return toast('Digite o nome.');
      Object.assign(c, { name, phone: maskPhone(m.q('[data-f=phone]').value), city: m.q('[data-f=city]').value.trim(), email: m.q('[data-f=email]').value.trim(), doc: m.q('[data-f=doc]').value.trim(), notes: m.q('[data-f=notes]').value.trim() });
      upsert('clients', c); m.close(); render(); toast('Cliente salvo.'); after && after(c.id);
    };
    if (id) m.q('[data-x=del]').onclick = async () => {
      const used = get('orders').some(o => o.clientId === id) || get('jobs').some(j => j.clientId === id) || get('payments').some(p => p.clientId === id);
      if (used) return toast('Este cliente tem pedidos ou serviços. Exclua-os antes.');
      if (await confirmBox('Excluir este cliente?')) { removeById('clients', id); m.close(); render(); }
    };
  }
  // Aba Clientes › cliente: todos os pedidos dele (em andamento e entregues) e os orçamentos.
  function clientOrdersHtml(id) {
    const st = get('stages'), stName = new Map(st.map(x => [x.id, x.name])), pays = get('payments');
    const ords = get('orders').filter(o => o.clientId === id).sort((a, b) => (Number(b.number) || 0) - (Number(a.number) || 0));
    const open = ords.filter(o => !C.orderDone(o)), done = ords.filter(o => C.orderDone(o));
    const row = o => { const total = C.orderTotal(o), stt = C.paymentStatus(total, C.paymentsFor('order', o.id, pays));
      return `<button class="row click" data-x="open" data-type="order" data-id="${o.id}"><div><b>Pedido #${o.number} · ${C.br(o.date)}</b><small>${C.piecesOf(o.items)} peças · ${esc(stName.get(o.stageId) || (st[0] && st[0].name) || '')}${o.due ? ' · entrega ' + C.br(o.due) : ''}</small><small>${esc((o.items || []).map(i => `${i.qty} ${i.product || i.model || ''}`).join(', '))}</small></div><div class="right"><b>${C.brl(total)}</b><br>${pill(stt)}</div></button>`; };
    const quotes = get('quotes').filter(q => q.clientId === id).sort((a, b) => (Number(b.number) || 0) - (Number(a.number) || 0));
    const QST = { pendente: 'Pendente', aprovado: 'Aprovado', recusado: 'Recusado / cancelado' };
    const qrow = q => `<button class="row click" data-x="open-quote" data-id="${q.id}"><div><b>Orçamento #${q.number} · ${C.br(q.date)}</b><small>${esc(QST[q.status] || q.status || 'Pendente')}</small></div><div class="right"><b>${C.brl(C.itemsTotal(q.items))}</b></div></button>`;
    return `<h3 class="accent" style="font-size:13px">Pedidos em andamento (${open.length})</h3><div class="list">${open.map(row).join('') || '<div class="empty">Nenhum pedido em andamento.</div>'}</div>
      <h3 class="accent" style="font-size:13px;margin-top:16px">Pedidos entregues (${done.length})</h3><div class="list">${done.map(row).join('') || '<div class="empty">Nenhum pedido entregue ainda.</div>'}</div>
      <h3 class="accent" style="font-size:13px;margin-top:16px">Orçamentos (${quotes.length})</h3><div class="list">${quotes.map(qrow).join('') || '<div class="empty">Nenhum orçamento.</div>'}</div>`;
  }
  function openClient(id) {
    const c = find('clients', id); if (!c) return;
    const prod = ui.area === 'producao', s = areaSt(), accs = C.accounts(s).filter(a => a.clientId === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const total = accs.reduce((a, x) => a + x.total, 0), paid = accs.reduce((a, x) => a + x.paid, 0), owed = accs.reduce((a, x) => a + x.owed, 0);
    const pays = s.payments.filter(p => p.clientId === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const detail = a => a.type === 'job' ? (a.doc.lines || []).map(l => `${l.name} ${C.qtyOf(l.qty)} pç × ${C.brl(l.price)}`).join(' + ') : (a.doc.items || []).map(i => `${i.qty} ${i.product}`).join(', ');
    const m = modal({ title: c.name, wide: true,
      body: `<div class="grid"><div class="metric"><span>${prod ? 'Total em pedidos' : 'Total mandado'}</span><b>${C.brl(total)}</b></div><div class="metric ok"><span>Já pagou</span><b>${C.brl(paid)}</b></div><div class="metric ${owed > 0 ? 'bad' : ''}"><span>Ainda deve</span><b>${C.brl(owed)}</b></div></div>
        <div class="actions" style="margin:12px 0"><button class="primary" data-x="pay">＋ Registrar pagamento</button>${c.phone ? `<a class="btn" href="${esc(waLink(c.phone))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${owed > 0 && c.phone ? `<a class="btn" href="${esc(waLink(c.phone, `Olá, ${c.name}! Tudo bem? Passando para lembrar do valor em aberto de ${C.brl(owed)} com a ${get('company').name}. Obrigado!`))}" target="_blank" rel="noopener">Cobrar no WhatsApp</a>` : ''}<button data-x="edit">Editar cadastro</button>${prod ? '<button data-x="order">＋ Pedido</button>' : '<button data-x="job">＋ Serviço</button>'}</div>
        ${prod ? clientOrdersHtml(id) : `<h3 class="accent" style="font-size:13px">Histórico</h3>`}${prod ? '' : `<div class="list">${accs.map(a => `<button class="row click" data-x="open" data-type="${a.type}" data-id="${a.id}"><div><b>${esc(a.label)} · ${C.br(a.date)}</b><small>${esc(detail(a))}</small></div><div class="right"><b>${C.brl(a.total)}</b><br>${pill(a.status)}</div></button>`).join('') || '<div class="empty">Nada ainda.</div>'}</div>`}
        <h3 class="accent" style="font-size:13px;margin-top:16px">Pagamentos</h3><div class="list">${pays.map(p => `<div class="row"><div><b>${C.brl(p.amount)}</b><small>${C.br(p.date)} · ${methodLabel(p.method, p.parcels)} · ${p.refType === 'order' ? 'Pedido' : 'Serviço'} #${(find(p.refType === 'order' ? 'orders' : 'jobs', p.refId) || {}).number || '?'}${p.kind === 'entrada' ? ' · entrada' : ''}</small></div></div>`).join('') || '<div class="empty">Nenhum pagamento.</div>'}</div>` });
    m.q('[data-x=pay]').onclick = () => { m.close(); openPayment({ clientId: id, area: ui.area, after: () => openClient(id) }); };
    m.q('[data-x=edit]').onclick = () => { m.close(); editClient(id, () => openClient(id)); };
    if (m.q('[data-x=job]')) m.q('[data-x=job]').onclick = () => { m.close(); openJob(); setTimeout(() => preselectClient(id), 0); };
    if (m.q('[data-x=order]')) m.q('[data-x=order]').onclick = () => { m.close(); openOrder(); setTimeout(() => preselectClient(id), 0); };
    m.qa('[data-x=open]').forEach(b => b.onclick = () => { m.close(); b.dataset.type === 'job' ? openJob(b.dataset.id) : openOrder(b.dataset.id); });
    m.qa('[data-x=open-quote]').forEach(b => b.onclick = () => { m.close(); openQuote(b.dataset.id); });
  }
  function preselectClient(id) { const sel = document.querySelector('.modal:last-child [data-client-select]'); if (sel) { sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true })); } }

  // ======================= Custos =======================
  function monthNav(label) { return `<div class="toolbar"><button data-act="month" data-d="-1" aria-label="Mês anterior">‹</button><b style="min-width:150px;text-align:center;text-transform:capitalize">${label}</b><button data-act="month" data-d="1" aria-label="Próximo mês">›</button></div>`; }
  const monthLabel = ym => new Date(ym + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  function renderCosts(el) {
    const ym = ui.month || monthOf(today()), { from, to } = C.period('month', ym + '-01');
    const cats = get('costCats'), catName = id => (cats.find(c => c.id === id) || {}).name || 'Sem categoria';
    const mine = areaSt().costs, list = C.expandCosts(mine, from, to), total = list.reduce((a, c) => a + C.cents(c.amount), 0);
    const byCat = C.report({ costs: mine, costCategories: cats }, from, to).byCategory;
    el.innerHTML = `<div class="heading"><div><h1>Custos</h1><div class="muted">Tudo o que sai da ${esc(AREA[ui.area].label.toLowerCase())}. Custos fixos marcados como mensais entram sozinhos todo mês.</div></div><div class="actions"><button data-act="cfg-tab" data-tab="custos">Categorias</button><button class="primary" data-act="cost-new">＋ Lançar custo</button></div></div>
      ${monthNav(monthLabel(ym))}
      <div class="two"><div class="card"><h2>Lançamentos · ${C.brl(C.fromCents(total))}</h2><div class="list">${list.map(c => `<button class="row click" data-act="cost-edit" data-id="${c.baseId || c.id}"><div><b>${esc(catName(c.categoryId))}</b><small>${C.br(c.occurrence)}${c.note ? ' · ' + esc(c.note) : ''}${c.recurring ? ' · <span class="accent">mensal</span>' : ''}</small></div><b>${C.brl(c.amount)}</b></button>`).join('') || '<div class="empty">Nenhum custo neste mês.</div>'}</div></div>
      <div class="card"><h2>Onde o dinheiro está indo</h2>${barsHtml(byCat, 'out')}</div></div>`;
  }
  function openCost(id) {
    const existing = id ? find('costs', id) : null, cats = get('costCats');
    const c = existing || { id: C.uid('cus'), area: ui.area, date: today(), amount: 0, categoryId: cats[0]?.id, note: '', recurring: false, endMonth: '' };
    const m = modal({ title: (existing ? 'Editar custo' : 'Lançar custo') + ' · ' + AREA[C.areaOfCost(c)].label, body: `<form class="form"><label>Data<input type="date" data-f="date" value="${c.date}"></label><label>Valor<input data-f="amount" inputmode="decimal" value="${c.amount ? C.moneyInput(c.amount) : ''}" placeholder="0,00" required></label>
      <label class="wide">Categoria<select data-f="cat">${cats.map(k => `<option value="${k.id}" ${k.id === c.categoryId ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label><label class="wide">Observação<input data-f="note" value="${esc(c.note)}" placeholder="Ex.: conta de luz de novembro"></label>
      <label class="check wide"><input type="checkbox" data-f="rec" ${c.recurring ? 'checked' : ''}> Custo fixo mensal (entra sozinho todo mês)</label><label class="wide ${c.recurring ? '' : 'hidden'}" data-endwrap>Parar depois do mês (deixe vazio para continuar)<input type="month" data-f="end" value="${esc(c.endMonth || '')}"></label></form>`,
      footer: `${existing ? '<button class="danger" data-x="del">Excluir</button>' : ''}<button data-x="cancel">Cancelar</button><button class="primary" data-x="save">Salvar</button>` });
    m.q('[data-f=rec]').onchange = e => m.q('[data-endwrap]').classList.toggle('hidden', !e.target.checked);
    m.q('[data-x=cancel]').onclick = m.close;
    m.q('[data-x=save]').onclick = () => {
      const amount = C.parseMoney(m.q('[data-f=amount]').value); if (amount <= 0) return toast('Digite o valor.');
      Object.assign(c, { date: C.iso(m.q('[data-f=date]').value) || today(), amount, categoryId: m.q('[data-f=cat]').value, note: m.q('[data-f=note]').value.trim(), recurring: m.q('[data-f=rec]').checked, endMonth: m.q('[data-f=rec]').checked ? m.q('[data-f=end]').value : '' });
      upsert('costs', c); m.close(); render(); toast('Custo salvo.');
    };
    if (existing) m.q('[data-x=del]').onclick = async () => {
      if (c.recurring) {
        const ym = ui.month || monthOf(today());
        const mm = modal({ title: 'Custo mensal', body: '<p>Este custo entra todo mês. O que você quer fazer?</p>', footer: '<button data-x="stop">Parar a partir deste mês</button><button class="danger" data-x="all">Apagar de todos os meses</button>' });
        mm.q('[data-x=stop]').onclick = () => { const prev = C.shift(ym + '-01', -1).slice(0, 7); if (prev < c.date.slice(0, 7)) removeById('costs', c.id); else { c.endMonth = prev; upsert('costs', c); } mm.close(); m.close(); render(); };
        mm.q('[data-x=all]').onclick = () => { removeById('costs', c.id); mm.close(); m.close(); render(); };
      } else if (await confirmBox('Excluir este custo?')) { removeById('costs', c.id); m.close(); render(); }
    };
  }
  function barsHtml(rows, cls = '', money = true) {
    const max = Math.max(1, ...rows.map(r => r.value));
    return rows.length && rows.some(r => r.value) ? `<div class="bars">${rows.map(r => `<div class="bar"><span>${esc(r.label)}</span><div class="track"><div class="fill ${r.cls || cls}" style="width:${(r.value / max * 100).toFixed(1)}%"></div></div><b class="nowrap">${money ? C.brl(r.value) : r.value + ' pç'}</b></div>`).join('')}</div>` : '<div class="empty">Nada no período.</div>';
  }

  // ======================= Financeiro =======================
  function renderFinance(el) {
    const s = areaSt(), prod = ui.area === 'producao';
    el.innerHTML = `<div class="heading"><div><h1>Financeiro</h1><div class="muted">Dinheiro que entra na ${esc(AREA[ui.area].label.toLowerCase())}. Saídas ficam em Custos.</div></div><button class="primary" data-act="pay-new">＋ Registrar pagamento</button></div>
      <div class="tabs"><button data-act="fin-tab" data-tab="entradas" class="${ui.finTab === 'entradas' ? 'sel' : ''}">Entradas</button><button data-act="fin-tab" data-tab="receber" class="${ui.finTab === 'receber' ? 'sel' : ''}">A receber</button></div><div data-body></div>`;
    const body = el.querySelector('[data-body]');
    if (ui.finTab === 'receber') {
      const rec = C.receivables(s), total = rec.reduce((a, r) => a + r.owed, 0);
      body.innerHTML = `<div class="notice" style="margin-bottom:12px">Total a receber: <b>${C.brl(total)}</b></div><div class="card"><div class="list">${rec.map(r => { const c = find('clients', r.clientId) || {}; return `<div class="row"><div><b>${esc(c.name || 'Cliente')}</b><small>${r.accounts.length} em aberto · último pagamento: ${r.lastPayment ? C.br(r.lastPayment) : 'nenhum'} · desde ${C.br(r.oldestOpen)}</small></div><div class="actions" style="justify-content:flex-end"><b style="color:#ff9b9b;align-self:center">${C.brl(r.owed)}</b><button class="small" data-act="client-open" data-id="${r.clientId}">Ver</button><button class="small primary" data-act="pay-new" data-client="${r.clientId}">Receber</button></div></div>`; }).join('') || '<div class="empty">Ninguém devendo. 🎉</div>'}</div></div>`;
      return;
    }
    const ym = ui.month || monthOf(today()), { from, to } = C.period('month', ym + '-01'), rep = C.report(s, from, to);
    const fq = ui.search.finance || '';
    const pays = rep.payments.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).filter(p => { if (!fq) return true; const ref = find(p.refType === 'order' ? 'orders' : 'jobs', p.refId) || {}; const hay = norm([clientName(p.clientId), '#' + ref.number, ref.number, methodLabel(p.method, p.parcels), p.notes, ...(ref.items || []).map(i => i.product)].join(' ')); return norm(fq).split(/\s+/).filter(Boolean).every(w => hay.includes(w)); });
    body.innerHTML = `${monthNav(monthLabel(ym))}<div class="grid"><div class="metric ok"><span>Entrou</span><b>${C.brl(rep.income)}</b></div>${rep.byMethod.map(x => `<div class="metric"><span>${x.label}</span><b>${C.brl(x.value)}</b></div>`).join('')}</div>
      <div class="card" style="margin-top:14px"><h2>Entradas do mês</h2><div class="toolbar"><input type="search" data-search="finance" placeholder="⌕ Pesquisar cliente, nº do pedido ou forma de pagamento" value="${esc(fq)}"></div><div class="table-wrap"><table class="table responsive"><thead><tr><th>Data</th><th>Cliente</th><th>${prod ? 'Pedido' : 'Serviço'}</th><th>Forma</th><th class="right">Valor</th><th></th></tr></thead><tbody>
      ${pays.map(p => `<tr><td>${C.br(p.date)}</td><td><b>${esc(clientName(p.clientId))}</b></td><td data-l="${prod ? 'Pedido' : 'Serviço'}"><a href="#" data-act="${p.refType === 'order' ? 'order-open' : 'job-open'}" data-id="${p.refId}" class="accent">${p.refType === 'order' ? 'Pedido' : 'Serviço'} #${(find(p.refType === 'order' ? 'orders' : 'jobs', p.refId) || {}).number || '?'}</a>${p.kind === 'entrada' ? ' · entrada' : ''}</td><td data-l="Forma">${methodLabel(p.method, p.parcels)}</td><td class="right nowrap"><b>${C.brl(p.amount)}</b></td><td><button class="small danger" data-act="pay-del" data-id="${p.id}" aria-label="Apagar">✕</button></td></tr>`).join('')}
      </tbody></table></div>${pays.length ? '' : `<div class="empty">${fq ? 'Nada encontrado nesta pesquisa.' : 'Nenhuma entrada neste mês.'}</div>`}</div>`;
  }

  // ======================= Relatórios =======================
  function repRange() {
    const t = today(), r = ui.rep;
    if (r.mode === 'custom') return { from: C.iso(r.from) || t, to: C.iso(r.to) || t };
    return C.period(r.mode === 'today' ? 'day' : r.mode, t);
  }
  function renderReports(el) {
    const prod = ui.area === 'producao', { from, to } = repRange(), r = C.report(areaSt(), from, to);
    const modes = [['today', 'Hoje'], ['week', 'Semana'], ['month', 'Mês'], ['custom', 'Período']];
    el.innerHTML = `<div class="heading"><div><h1>Relatórios · ${esc(AREA[ui.area].label)}</h1><div class="muted">${C.br(from)} a ${C.br(to)} · a ${esc(AREA[ui.area].label.toLowerCase())} está ${r.balance >= 0 ? '<b style="color:#7ee0a8">ganhando</b>' : '<b style="color:#ff8a8a">perdendo</b>'}</div></div><button class="primary" data-act="report-pdf">Baixar PDF</button></div>
      <div class="tabs">${modes.map(([k, l]) => `<button data-act="rep-mode" data-mode="${k}" class="${ui.rep.mode === k ? 'sel' : ''}">${l}</button>`).join('')}</div>
      ${ui.rep.mode === 'custom' ? `<div class="toolbar"><label>De<input type="date" data-rep="from" value="${from}"></label><label>Até<input type="date" data-rep="to" value="${to}"></label></div>` : ''}
      ${prod ? `<div class="grid sold-row"><div class="metric sold big"><span>Vendido no período</span><b>${C.brl(r.sold)}</b><small>${r.soldCount} ${r.soldCount === 1 ? 'pedido' : 'pedidos'} · ${r.soldPieces} peças</small></div><div class="metric ok"><span>Já recebido dessas vendas</span><b>${C.brl(r.soldPaid)}</b><small>${r.sold ? Math.round(r.soldPaid / r.sold * 100) : 0}% do vendido</small></div><div class="metric warn"><span>Falta receber dessas vendas</span><b>${C.brl(r.soldOpen)}</b></div></div>` : ''}
      <div class="grid" style="margin-top:12px"><div class="metric ok"><span>Entrou (caixa)</span><b>${C.brl(r.income)}</b></div><div class="metric bad"><span>Saiu</span><b>${C.brl(r.expense)}</b></div><div class="metric ${r.balance >= 0 ? 'ok' : 'bad'}"><span>Saldo</span><b>${C.brl(r.balance)}</b></div><div class="metric acc"><span>Peças produzidas</span><b>${r.production.total}</b></div><div class="metric warn"><span>A receber (fim do período)</span><b>${C.brl(r.receivable)}</b></div></div>
      <div class="two" style="margin-top:14px">
        <div class="card"><h2>${prod ? 'Vendido x entrou x saiu' : 'Entrou x saiu'}</h2>${barsHtml([...(prod ? [{ label: 'Vendido', value: r.sold, cls: 'sold' }] : []), { label: 'Entrou', value: r.income, cls: 'in' }, { label: 'Saiu', value: r.expense, cls: 'out' }])}</div>
        ${prod ? `<div class="card"><h2>Vendas por cliente</h2>${barsHtml(r.soldByClient, 'sold')}</div>` : ''}
        <div class="card"><h2>Entradas por forma</h2>${barsHtml(r.byMethod, 'in')}</div>
        <div class="card"><h2>Custos por categoria</h2>${barsHtml(r.byCategory, 'out')}</div>
        <div class="card"><h2>${prod ? 'Peças entregues por produto' : 'Peças feitas por serviço'}</h2>${barsHtml(prod ? r.production.byProduct : r.production.byService, '', false)}<p class="hint">${prod ? 'O pedido conta quando é entregue.' : 'O serviço conta quando fica pronto.'}</p></div>
        <div class="card"><h2>Peças por cliente</h2>${barsHtml(r.production.byClient, '', false)}</div>
      </div>`;
    el.querySelectorAll('[data-rep]').forEach(i => i.addEventListener('change', () => { ui.rep[i.dataset.rep] = i.value; render(); }));
  }

  // ======================= Agenda =======================
  function renderAgenda(el) {
    const t = today(), rems = get('reminders').filter(r => C.areaOfReminder(r) === ui.area).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const pending = rems.filter(r => !r.done), done = rems.filter(r => r.done).slice(-10).reverse();
    const s = areaSt(), until = C.shift(t, 14);
    const deliveries = s.orders.filter(o => !C.orderDone(o) && o.due && o.due <= until).map(o => ({ date: o.due, text: `Pedido #${o.number} · ${clientName(o.clientId)} · ${C.piecesOf(o.items)} pç`, act: 'order-open', id: o.id }))
      .concat(s.jobs.filter(j => !C.jobDone(j) && j.due && j.due <= until).map(j => ({ date: j.due, text: `Serviço #${j.number} · ${clientName(j.clientId)} · ${C.piecesOf(j.lines)} pç`, act: 'job-open', id: j.id }))).sort((a, b) => a.date.localeCompare(b.date));
    el.innerHTML = `<div class="heading"><div><h1>Agenda</h1><div class="muted">${esc(AREA[ui.area].label)}: lembretes avulsos (ex.: “ligar para fulano às 15h”) e entregas dos próximos 14 dias.</div></div><button class="primary" data-act="rem-new">＋ Lembrete</button></div>
      <div class="two"><div class="card"><h2>Lembretes</h2><div class="list">${pending.map(r => `<div class="row"><label class="check" style="flex:1"><input type="checkbox" data-change="rem-done" data-id="${r.id}"><span><b>${esc(r.title)}</b><small class="${r.date < t ? 'accent' : ''}">${C.br(r.date)}${r.time ? ' às ' + r.time : ''}</small></span></label><button class="small" data-act="rem-edit" data-id="${r.id}">Editar</button></div>`).join('') || '<div class="empty">Nenhum lembrete.</div>'}</div>
        ${done.length ? `<h2 style="margin-top:16px">Feitos</h2><div class="list">${done.map(r => `<div class="row"><label class="check" style="flex:1;opacity:.6"><input type="checkbox" checked data-change="rem-done" data-id="${r.id}"><span><s>${esc(r.title)}</s><small>${C.br(r.date)}</small></span></label><button class="small danger" data-act="rem-del" data-id="${r.id}">✕</button></div>`).join('')}</div>` : ''}</div>
      <div class="card"><h2>Entregas</h2><div class="list">${deliveries.map(d => `<button class="row click" data-act="${d.act}" data-id="${d.id}"><div><b>${esc(d.text)}</b></div>${dueTag(d.date)}</button>`).join('') || '<div class="empty">Nenhuma entrega nos próximos 14 dias.</div>'}</div></div></div>`;
  }
  function openReminder(id) {
    const r = (id && find('reminders', id)) || { id: C.uid('lem'), area: ui.area, title: '', date: today(), time: '', done: false };
    const m = modal({ title: id ? 'Editar lembrete' : 'Novo lembrete', body: `<form class="form"><label class="wide">O que lembrar<input data-f="title" value="${esc(r.title)}" placeholder="Ex.: ligar para fulano" required></label><label>Dia<input type="date" data-f="date" value="${r.date}"></label><label>Hora<input type="time" data-f="time" value="${r.time}"></label><p class="wide hint">O celular avisa no dia e hora escolhidos (se os avisos estiverem ligados em Configurações › Avisos).</p></form>`,
      footer: `${id ? '<button class="danger" data-x="del">Excluir</button>' : ''}<button data-x="cancel">Cancelar</button><button class="primary" data-x="save">Salvar</button>` });
    m.q('[data-x=cancel]').onclick = m.close;
    m.q('[data-x=save]').onclick = () => { const title = m.q('[data-f=title]').value.trim(); if (!title) return toast('Escreva o lembrete.'); Object.assign(r, { title, date: C.iso(m.q('[data-f=date]').value) || today(), time: m.q('[data-f=time]').value }); upsert('reminders', r); m.close(); render(); toast('Lembrete salvo.'); };
    if (id) m.q('[data-x=del]').onclick = () => { removeById('reminders', r.id); m.close(); render(); };
  }

  // ======================= Configurações =======================
  function renderConfig(el) {
    const tabs = [['conta', 'Minha conta'], ['aparencia', 'Aparência'], ['empresa', 'Empresa'], ['producao', 'Produção'], ...(tabOn('terceirizacao') ? [['servicos', 'Terceirização']] : []), ['custos', 'Custos'], ['avisos', 'Avisos'], ['usuarios', 'Usuários'], ['dados', 'Dados e backup'], ['creditos', 'Recarregar créditos'], ['atualizacoes', 'Atualizações']];
    el.innerHTML = `<div class="heading"><div><h1>Configurações</h1><div class="muted">Tudo pode ser mudado a qualquer momento. As mudanças são salvas sozinhas.</div></div><div class="actions"><span class="autosave" data-autosave aria-live="polite"></span><button data-act="logout">↪ Sair</button></div></div>
      <div class="tabs">${tabs.map(([k, l]) => `<button data-act="cfg-tab" data-tab="${k}" class="${ui.cfgTab === k ? 'sel' : ''}">${l}</button>`).join('')}</div><div data-body></div>`;
    const b = el.querySelector('[data-body]'), s = get('settings');
    const listEditor = (name, title, extra = '') => { const list = get(name); return `<div class="card" data-list-card="${name}"><h2>${title}</h2>${extra}<div class="list">${list.map((x, i) => `<div class="stage-row" data-row="${x.id}"><span class="muted">${i + 1}.</span><input data-name value="${esc(x.name)}" aria-label="Nome">${name === 'stages' ? `<button class="small" data-act="list-move" data-list="${name}" data-id="${x.id}" data-d="-1" aria-label="Subir">↑</button><button class="small" data-act="list-move" data-list="${name}" data-id="${x.id}" data-d="1" aria-label="Descer">↓</button>` : `${name === 'products' ? `<label class="check" style="font-size:12px"><input type="checkbox" data-active ${x.active !== false ? 'checked' : ''}>ativo</label>` : ''}<span></span>`}<button class="small danger" data-act="list-del" data-list="${name}" data-id="${x.id}" aria-label="Remover">✕</button></div>`).join('')}</div>
      <div class="actions" style="margin-top:10px"><input data-new placeholder="Novo item" style="flex:1;min-width:160px"><button data-act="list-add" data-list="${name}">＋ Adicionar</button></div></div>`; };
    if (ui.cfgTab === 'conta') {
      const sess = window.MM_SESSION || {};
      b.innerHTML = `<div class="card"><h2>Minha conta</h2><p>Usuário: <b>${esc(sess.username || '')}</b> · ${sess.role === 'admin' ? 'administrador' : 'funcionário'}</p></div>
        <div class="card"><h2>WhatsApp</h2><p class="muted">Onde abrir as conversas quando clicar no botão do WhatsApp. Vale só para este computador.</p>
        <div class="viewsw" role="group"><button data-act="wa-mode" data-v="app" class="${waMode() === 'app' ? 'sel' : ''}">Aplicativo do WhatsApp (Windows)</button><button data-act="wa-mode" data-v="web" class="${waMode() === 'web' ? 'sel' : ''}">WhatsApp Web (navegador)</button></div>
        <p class="hint" style="margin-top:8px">No aplicativo, a conversa abre no WhatsApp que já está aberto, sem criar abas. Precisa do WhatsApp para Windows instalado (grátis na Microsoft Store).</p></div>
        <div class="card"><h2>E-mail para recuperar o PIN</h2><p class="muted">Se você esquecer o PIN, toque em “Esqueci o PIN” na tela de entrada e receba um link neste e-mail para criar um PIN novo.</p>
        ${sess.local ? '<div class="notice">No modo de teste não dá para recuperar por e-mail. Isso funciona depois que o app for publicado.</div>' : `<div class="form"><label class="wide">Seu e-mail<input type="email" data-recovery value="${esc(sess.recoveryEmail || '')}" placeholder="seu@email.com" autocomplete="email"></label></div><div class="actions" style="margin-top:10px"><button class="primary" data-act="recovery-save">Salvar e-mail</button></div>`}</div>`;
    } else if (ui.cfgTab === 'aparencia') {
      if (window.CamomilaTheme) window.CamomilaTheme.renderPanel(b); else b.innerHTML = '<div class="card">Aparência indisponível.</div>';
    } else if (ui.cfgTab === 'empresa') {
      const c = { ...(app.company || {}), ...Object.fromEntries(Object.entries(get('company')).filter(([, v]) => v)) };
      b.innerHTML = `<div class="card"><h2>Dados que aparecem no orçamento, na OS e nos PDFs</h2><form class="form" data-form="company"><label class="wide">Nome<input data-f="name" value="${esc(c.name)}"></label><label>WhatsApp<input data-f="phone" data-phone value="${esc(c.phone)}"></label><label>Instagram<input data-f="instagram" value="${esc(c.instagram)}" placeholder="@camomilauniformes"></label><label class="wide">Endereço<input data-f="address" value="${esc(c.address)}"></label><label class="wide">CNPJ (opcional)<input data-f="doc" value="${esc(c.doc)}"></label></form><p class="hint">As mudanças são salvas automaticamente.</p></div>`;
    } else if (ui.cfgTab === 'producao') {
      b.innerHTML = `<div class="card"><h2>Prazos</h2><div class="form"><label>Prazo de entrega padrão (dias úteis)<input type="number" min="0" data-s="dueDays" value="${s.dueDays}"></label><label>Validade do orçamento (dias)<input type="number" min="1" data-s="quoteValidity" value="${s.quoteValidity}"></label><label>Prazo de entrega que vai no orçamento<input data-s="quoteDeadline" data-text value="${esc(s.quoteDeadline || `${s.dueDays} dias úteis após a aprovação da arte`)}"></label><label>Forma de pagamento que vai no orçamento<input data-s="quotePayment" data-text value="${esc(s.quotePayment || '50% de entrada e 50% na entrega')}"></label><label class="wide">Feriados e dias sem expediente da empresa (um por linha, dd/mm/aaaa)<textarea rows="3" data-s="holidays">${(s.holidays || []).map(C.br).join('\n')}</textarea></label></div><p class="hint">Sábados, domingos e feriados nacionais já são pulados.</p></div>`
        + listEditor('stages', 'Etapas do quadro de produção', '<p class="hint">A última etapa conta como “entregue”.</p>') + listEditor('products', 'Produtos');
    } else if (ui.cfgTab === 'servicos') {
      const svcs = get('services');
      b.innerHTML = `<div class="card"><h2>Serviços de terceirização e preço padrão por peça</h2><div class="list">${svcs.map(x => `<div class="stage-row" data-row="${x.id}" style="grid-template-columns:1fr 120px auto auto"><input data-name value="${esc(x.name)}" aria-label="Serviço"><input data-price inputmode="decimal" value="${C.moneyInput(x.price)}" aria-label="Preço por peça"><label class="check" style="font-size:12px"><input type="checkbox" data-active ${x.active !== false ? 'checked' : ''}>ativo</label><button class="small danger" data-act="list-del" data-list="services" data-id="${x.id}" aria-label="Remover">✕</button></div>`).join('')}</div>
        <div class="actions" style="margin-top:10px"><input data-new placeholder="Novo serviço" style="flex:1;min-width:160px"><button data-act="list-add" data-list="services">＋ Adicionar</button><button class="primary" data-act="list-save" data-list="services">Salvar</button></div><p class="hint">Desativar esconde o serviço dos novos lançamentos, sem apagar o histórico.</p></div>
        <div class="card"><h2>Prazo padrão da terceirização</h2><div class="form"><label>Dias úteis<input type="number" min="0" data-s="jobDueDays" value="${s.jobDueDays}"></label></div></div>`;
    } else if (ui.cfgTab === 'custos') {
      b.innerHTML = listEditor('costCats', 'Categorias de custo');
    } else if (ui.cfgTab === 'avisos') {
      b.innerHTML = `<div class="card"><h2>Avisos no celular</h2><div data-push class="list"><div class="muted">Verificando…</div></div></div>
        <div class="card"><h2>Quando avisar</h2><div class="form"><label>Horário dos avisos de prazo e pagamento<input type="time" data-s="notifyTime" value="${s.notifyTime}"></label><label>Avisar pagamento pendente depois de (dias)<input type="number" min="1" data-s="pendingDays" value="${s.pendingDays}"></label></div>
        <p class="hint">Avisos: prazo chegando (1 dia antes e no dia), pedido atrasado, cliente com pagamento pendente e os lembretes da Agenda.</p></div>`;
      window.CamomilaPush && window.CamomilaPush.renderPanel(b.querySelector('[data-push]'));
    } else if (ui.cfgTab === 'usuarios') renderUsers(b);
    else if (ui.cfgTab === 'dados') {
      const sess = window.MM_SESSION || {};
      b.innerHTML = `<div class="card"><h2>Onde ficam os dados da ${esc(app.shortName)}</h2><div class="notice">
        <p style="margin-top:0"><b>Na nuvem (Supabase):</b> todos os cadastros ficam num banco de dados seguro, num espaço só da ${esc(app.shortName)}. Ninguém de outra empresa consegue ver.</p>
        <p><b>Neste aparelho:</b> uma cópia, para o app abrir e salvar sem internet. Quando a conexão volta, tudo sobe sozinho.</p>
        <p style="margin-bottom:0"><b>Backup automático:</b> uma cópia completa por dia, guardada neste aparelho e na nuvem, dos últimos 30 dias. Excluídos ficam 30 dias na Lixeira.</p></div>
        <p class="muted">Situação: <b>${sess.local ? 'modo de teste (só neste aparelho)' : sess.offline ? 'sem internet agora' : 'conectado à nuvem'}</b> · alterações esperando internet: <b>${window.mmCloudPendingCount ? window.mmCloudPendingCount() : 0}</b></p>
        <p class="muted">Neste aparelho (versão ${esc((window.UPDATES || {}).CURRENT || document.getElementById('appVersion')?.textContent || '')}): <b>${get('orders').length}</b> pedidos · <b>${get('quotes').length}</b> orçamentos · <b>${get('os').length}</b> OS · <b>${get('clients').length}</b> clientes · <b>${get('payments').length}</b> pagamentos · espaço usado ${window.mmLocalUsage ? (window.mmLocalUsage() / 1048576).toFixed(1) + ' MB' : '?'}</p>
        ${!sess.local ? '<div class="actions"><button data-act="force-resync">🔄 Baixar tudo da nuvem de novo</button></div><p class="hint">Use se este aparelho estiver mostrando números diferentes de outro. Antes, o app envia o que estiver pendente e guarda uma cópia.</p>' : ''}</div>
        <div class="card"><h2>🗑️ Lixeira <small class="muted">(30 dias)</small></h2><div data-trash class="list"></div></div>
        <div class="card"><h2>Backups automáticos</h2><p class="muted">Clique em <b>Restaurar</b> para voltar tudo como estava naquele dia (em todos os aparelhos). Antes de restaurar, o app guarda uma cópia de agora.</p><div class="actions" style="margin-bottom:10px"><button data-act="backup-now">Fazer backup agora</button>${(window.MM_SESSION || {}).role === 'admin' && !sess.local ? '<button data-act="drive-backup">☁️ Enviar backup para o Google Drive agora</button>' : ''}</div><div data-backups class="list"><p class="muted">Carregando…</p></div></div>
        <div class="card"><h2>Cópia manual</h2><p class="muted">Baixe um arquivo com todos os dados, ou restaure um arquivo baixado antes.</p><div class="actions"><button class="primary" data-act="backup-download">Baixar backup agora</button><label class="primary" style="display:inline-flex;align-items:center;padding:10px 13px;border-radius:11px;cursor:pointer;background:var(--panel2);border:1px solid var(--line);color:var(--text);font-size:14px">Restaurar arquivo<input type="file" accept=".json,application/json" data-change="backup-restore" hidden></label></div></div>`;
      const tr = get('trash').filter(x => x.kind === 'quotes' || Date.now() - Date.parse(x.deletedAt || 0) < 30 * 86400000);
      b.querySelector('[data-trash]').innerHTML = tr.length ? tr.map(e => `<div class="row"><div><b>${esc(trashLabel(e))}</b><div class="muted" style="font-size:12px">Excluído em ${new Date(e.deletedAt).toLocaleString('pt-BR')}${e.deletedBy ? ' por ' + esc(e.deletedBy) : ''}</div></div><button class="small" data-act="trash-restore" data-id="${e.id}">↺ Restaurar</button></div>`).join('') : '<p class="muted">A lixeira está vazia.</p>';
      const bl = b.querySelector('[data-backups]');
      (window.mmBackupsList ? window.mmBackupsList() : Promise.resolve([])).then(list => {
        bl.innerHTML = list.length ? list.slice(0, 40).map(x => `<div class="row"><div><b>${new Date(x.at).toLocaleString('pt-BR')}</b><div class="muted" style="font-size:12px">${x.where === 'nuvem' ? '☁️ na nuvem' : '💻 neste aparelho'} · ${x.records} conjuntos de dados</div></div><button class="small" data-act="backup-restore-auto" data-where="${x.where}" data-id="${esc(String(x.id))}">Restaurar</button></div>`).join('') : '<p class="muted">Ainda não tem backup automático. O primeiro é feito alguns segundos depois de abrir o app.</p>';
      }).catch(() => { bl.innerHTML = '<p class="muted">Não foi possível listar os backups agora.</p>'; });
    } else if (ui.cfgTab === 'creditos') {
      renderCredits(b);
    } else if (ui.cfgTab === 'atualizacoes') {
      b.innerHTML = `<div class="card"><h2>Atualizações</h2><div data-updates class="list"></div></div>`;
      window.CamomilaUpdates && window.CamomilaUpdates.renderPanel(b.querySelector('[data-updates]'));
    }
  }
  // Recarregar créditos do Camom Magic: PIN de recarga (+100) que só o programador sabe
  async function renderCredits(el) {
    const CC = window.CamomCredits, sess = window.MM_SESSION || {};
    if (!CC) { el.innerHTML = '<div class="card"><h2>Recarregar créditos</h2><p class="muted">Abra a aba ✦ Camom Magic uma vez e volte aqui.</p></div>'; return; }
    let users = [{ username: sess.username || 'local', full_name: sess.fullName || sess.username || 'Eu' }];
    try { const supa = window.mmSupabase && window.mmSupabase(); if (supa && !sess.local) { const { data } = await supa.from('malharia_members').select('username,full_name'); (data || []).forEach(u => { if (!users.some(x => x.username === u.username)) users.push(u); }); } } catch (_) {}
    CC.known().forEach(u => { if (!users.some(x => x.username === u)) users.push({ username: u, full_name: u }); });
    const opt = u => `<option value="${esc(u.username)}">${esc(u.full_name || u.username)} — 🪙 ${CC.get(u.username).balance}</option>`;
    el.innerHTML = `<div class="card"><h2>🪙 Recarregar créditos do Camom Magic</h2><p class="muted">Cada recarga adiciona <b>100 créditos</b>. Precisa do PIN de recarga.</p>
      <div class="form"><label>Para quem<select data-cr-user>${users.map(opt).join('')}</select></label><label>PIN de recarga<input type="password" inputmode="numeric" autocomplete="off" data-cr-pin placeholder="••••••"></label></div>
      <div class="actions" style="margin-top:10px"><button class="primary" data-cr-go>＋ Recarregar 100 créditos</button><span class="muted" data-cr-msg></span></div></div>`;
    const go = async () => {
      const pinEl = el.querySelector('[data-cr-pin]'), msg = el.querySelector('[data-cr-msg]'), u = el.querySelector('[data-cr-user]').value;
      if (!(await CC.checkPin(pinEl.value))) { pinEl.value = ''; msg.textContent = 'PIN errado.'; msg.style.color = '#c62828'; return; }
      const bal = CC.add(u, 100); pinEl.value = ''; msg.style.color = ''; msg.textContent = `✓ +100 para ${u} · saldo ${bal}`; toast(`🪙 +100 créditos para ${u}`);
      const o = el.querySelector(`[data-cr-user] option[value="${CSS.escape(u)}"]`); if (o) o.textContent = o.textContent.replace(/🪙 \d+/, '🪙 ' + bal);
    };
    el.querySelector('[data-cr-go]').onclick = go; el.querySelector('[data-cr-pin]').onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  function saveSettingsFromDom() {
    const s = get('settings');
    document.querySelectorAll('#page-config [data-s]').forEach(i => {
      const k = i.dataset.s;
      if (k === 'holidays') s.holidays = i.value.split(/\n|,/).map(x => x.trim()).map(x => /^\d{2}\/\d{2}\/\d{4}$/.test(x) ? x.split('/').reverse().join('-') : C.iso(x)).filter(Boolean);
      else if (k === 'notifyTime') s[k] = i.value || '08:00';
      else if (i.hasAttribute('data-text')) s[k] = i.value.trim();
      else if (i.value !== '') s[k] = Math.max(0, Number(i.value) || 0);
    });
    put('settings', s);
  }
  function saveCompanyFromDom() { const f = document.querySelector('[data-form=company]'); if (!f) return; const c = get('company'); f.querySelectorAll('[data-f]').forEach(i => { c[i.dataset.f] = i.value.trim(); }); put('company', c); }
  // Salvamento automático das Configurações (sem botão Salvar).
  const autoTimers = {};
  function autosaved(state) {
    const el = document.querySelector('#page-config [data-autosave]'); if (!el) return;
    el.textContent = state === 'saving' ? 'Salvando…' : '✓ Salvo'; el.classList.toggle('on', true);
    clearTimeout(autoTimers.badge); if (state !== 'saving') autoTimers.badge = setTimeout(() => el.classList.remove('on'), 1800);
  }
  function autoSave(key, fn, delay = 450) {
    autosaved('saving'); clearTimeout(autoTimers[key]);
    autoTimers[key] = setTimeout(() => { try { fn(); autosaved('ok'); } catch (err) { toast(err.message || 'Não foi possível salvar.'); } }, delay);
  }
  function onConfigEdit(e) {
    const t = e.target; if (!t.closest || !t.closest('#page-config')) return;
    const card = t.closest('[data-list-card]');
    if (card && t.closest('[data-row]')) return autoSave('list-' + card.dataset.listCard, () => saveListFromDom(card.dataset.listCard), t.type === 'checkbox' ? 0 : 450);
    if (t.matches('[data-s]')) return autoSave('settings', saveSettingsFromDom, t.tagName === 'TEXTAREA' ? 800 : 450);
    if (t.closest('[data-form=company]')) return autoSave('company', saveCompanyFromDom);
  }
  document.addEventListener('input', onConfigEdit);
  document.addEventListener('change', onConfigEdit);
  // Enter no campo "Novo item" já adiciona.
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches && e.target.matches('#page-config [data-new]')) { e.preventDefault(); const btn = e.target.parentElement.querySelector('[data-act=list-add]'); if (btn) btn.click(); } });
  function saveListFromDom(name) {
    const host = document.querySelector('#page-config [data-body]'); const old = get(name);
    const rows = [...host.querySelectorAll(`[data-row]`)].filter(r => old.some(x => x.id === r.dataset.row));
    const list = rows.map(r => { const x = { ...old.find(o => o.id === r.dataset.row) }; x.name = r.querySelector('[data-name]').value.trim() || x.name; const p = r.querySelector('[data-price]'); if (p) x.price = C.parseMoney(p.value); const a = r.querySelector('[data-active]'); if (a) x.active = a.checked; return x; });
    put(name, list); return list;
  }
  async function renderUsers(el) {
    const sess = window.MM_SESSION || {}, supa = window.mmSupabase && window.mmSupabase();
    if (sess.local || !supa) { el.innerHTML = `<div class="card"><h2>Usuários</h2><p class="muted">${sess.local ? 'No modo de teste há só o acesso deste aparelho.' : 'Precisa de internet para gerenciar usuários.'} Com o Supabase configurado, o administrador libera aqui o nome de cada funcionário, e ele entra com esse nome e um PIN que ele mesmo escolhe.</p></div>`; return; }
    el.innerHTML = '<div class="card"><div class="muted">Carregando…</div></div>';
    const [{ data: members, error }, { data: invites }] = await Promise.all([supa.from('malharia_members').select('user_id,username,full_name,role,created_at,recovery_email').order('created_at'), sess.role === 'admin' ? supa.from('malharia_invites').select('*') : Promise.resolve({ data: [] })]);
    if (error) { el.innerHTML = `<div class="card"><p>Não foi possível carregar os usuários: ${esc(error.message)}</p></div>`; return; }
    const admin = sess.role === 'admin';
    el.innerHTML = `<div class="card"><h2>Quem entra no app</h2><div class="list">${(members || []).map(u => `<div class="row"><div><b>${esc(u.full_name || u.username)}</b><small>usuário: ${esc(u.username)} · ${u.role === 'admin' ? 'administrador' : 'funcionário'}</small><small>${u.recovery_email ? `✉ ${esc(u.recovery_email)}` : '<span style="color:var(--bad)">sem e-mail para recuperar o PIN</span>'}</small></div><div class="qacts">${admin || u.user_id === (sess.user || {}).id ? `<button class="small" data-act="user-email" data-id="${u.user_id}" data-email="${esc(u.recovery_email || '')}" data-name="${esc(u.full_name || u.username)}">✉ E-mail</button>` : ''}${admin && u.role !== 'admin' ? `<button class="small danger" data-act="user-del" data-id="${u.user_id}">Tirar acesso</button>` : ''}</div></div>`).join('')}</div></div>
      ${admin ? `<div class="card"><h2>Liberar um funcionário</h2><p class="muted">Cadastre o nome de usuário aqui. Depois, no aparelho dele, ele digita esse mesmo nome e escolhe um PIN: na primeira vez, o acesso é criado.</p><div class="form"><label>Nome de usuário<input data-inv="username" placeholder="ex.: joana" autocapitalize="none"></label><label>Nome<input data-inv="full_name" placeholder="Joana"></label><label class="wide">E-mail pessoal (para recuperar o PIN)<input data-inv="email" type="email" placeholder="joana@gmail.com" autocomplete="off"></label></div><div class="actions" style="margin-top:10px"><button class="primary" data-act="invite-add">Liberar</button></div>
      ${(invites || []).length ? `<h3 class="accent" style="font-size:13px;margin-top:14px">Aguardando primeiro acesso</h3><div class="list">${invites.map(i => `<div class="row"><div><b>${esc(i.username)}</b><small>${esc(i.full_name)}${i.recovery_email ? ' · ✉ ' + esc(i.recovery_email) : ''}</small></div><button class="small danger" data-act="invite-del" data-id="${esc(i.username)}">Cancelar</button></div>`).join('')}</div>` : ''}<p class="hint">Esqueceu o PIN? Na tela de entrada, toque em <b>Esqueci o PIN</b> e digite o seu e-mail: o link para criar um PIN novo chega no e-mail pessoal de cada um.</p></div>` : ''}`;
  }

  // ======================= Cliques e mudanças (delegados) =======================
  document.addEventListener('click', async e => {
    const areaBtn = e.target.closest('button[data-area]'); if (areaBtn && !e.target.closest('.modal')) { setArea(areaBtn.dataset.area); return; }
    const toA = e.target.closest('[data-to-area]'); if (toA && toA.dataset.toArea && toA.dataset.toArea !== ui.area && !e.target.closest('.modal')) setArea(toA.dataset.toArea);
    const goEl = e.target.closest('[data-go]');
    if (goEl && !e.target.closest('.modal')) { e.preventDefault(); go(goEl.dataset.go); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.tagName === 'A') e.preventDefault();
    const id = a.dataset.id, act = a.dataset.act;
    switch (act) {
      case 'logout': return window.mmLogout();
      case 'more': return openMore();
      case 'prod-tab': ui.prodTab = a.dataset.tab; return render();
      case 'ord-period': ui.ordPeriod = a.dataset.p; return render();
      case 'order-del': { e.stopPropagation(); deleteOrder(id).then(ok => { if (ok) render(); }); return; }
      case 'fin-tab': ui.finTab = a.dataset.tab; return ui.page === 'financeiro' ? render() : go('financeiro');
      case 'cfg-tab': ui.cfgTab = a.dataset.tab; return ui.page === 'config' ? render() : go('config');
      case 'month': { const ym = ui.month || monthOf(today()); ui.month = (Number(a.dataset.d) > 0 ? C.shift(ym + '-28', 5) : C.shift(ym + '-01', -1)).slice(0, 7); return render(); }
      case 'rep-mode': ui.rep.mode = a.dataset.mode; if (a.dataset.mode === 'custom' && !ui.rep.from) { const p = C.period('month', today()); ui.rep.from = p.from; ui.rep.to = p.to; } return render();
      case 'report-pdf': { const { from, to } = repRange(); return window.CamomilaPDF.report(C.report(areaSt(), from, to), { company: get('company'), area: ui.area, areaLabel: AREA[ui.area].label }); }
      case 'quote-new': return openQuote();
      case 'quote-edit': e.stopPropagation(); return openQuote(id);
      case 'quote-os': e.stopPropagation(); return quoteToOS(id);
      case 'quote-pdf': e.stopPropagation(); return quotePdf(id);
      case 'quote-approve': e.stopPropagation(); return approveQuote(id);
      case 'quote-filter': ui.quoteFilter = a.dataset.f; return render();
      case 'os-new': return openOS();
      case 'os-edit': if (e.target.closest('select')) return; return openOS(id);
      case 'os-open': e.stopPropagation(); return openOS(id);
      case 'os-filter': ui.osFilter = a.dataset.f; return render();
      case 'os-pdf': e.stopPropagation(); return osPdf(id);
      case 'os-view': try { localStorage.setItem('cm-local-os-view', a.dataset.v); } catch (_) {} return render();
      case 'quote-del': { e.stopPropagation(); const q = find('quotes', id); if (!q) return;
        confirmBox(`Excluir o orçamento <b>${String(q.number).padStart(3, '0')}</b> de <b>${esc(clientName(q.clientId))}</b>?<br><small>Ele vai para a Lixeira (Configurações › Dados e backup) e pode ser restaurado quando quiser.</small>`, 'Excluir', true).then(ok => { if (ok) { removeById('quotes', id); render(); toast('Orçamento excluído. Está na Lixeira.'); } }); return; }
      case 'os-del': { e.stopPropagation(); deleteOS(id).then(ok => { if (ok) render(); }); return; }
      case 'os-dup': e.stopPropagation(); return duplicateOS(id);
      case 'os-to-order': e.stopPropagation(); return osToOrder(id);
      case 'os-order': { e.stopPropagation(); const o = find('os', id); return o && o.orderId && find('orders', o.orderId) ? openOrder(o.orderId) : toast('O pedido desta OS foi excluído.'); }
      case 'quote-dup': e.stopPropagation(); return duplicateQuote(id);
      case 'quote-refuse': e.stopPropagation(); return setQuoteStatus(id, 'recusado');
      case 'quote-reopen': e.stopPropagation(); return setQuoteStatus(id, 'aberto');
      case 'quote-wa': e.stopPropagation(); return quoteWhatsApp(id);
      case 'quote-order': { e.stopPropagation(); const q = find('quotes', id); if (q && q.orderId && find('orders', q.orderId)) return openOrder(q.orderId); return toast('O pedido deste orçamento foi excluído.'); }
      case 'order-new': return openOrder();
      case 'order-open': if (e.target.closest('select')) return; return openOrder(id);
      case 'job-new': return openJob();
      case 'job-open': if (e.target.closest('select')) return; return openJob(id);
      case 'client-new': return editClient();
      case 'client-open': return openClient(id);
      case 'wa-mode': try { localStorage.setItem('cm-local-wa-mode', a.dataset.v); } catch (_) {} toast(a.dataset.v === 'app' ? 'WhatsApp vai abrir no aplicativo do Windows.' : 'WhatsApp vai abrir no navegador.'); return render();
      case 'client-edit': e.stopPropagation(); return editClient(id);
      case 'client-wa': { e.stopPropagation(); const c = find('clients', id); if (c && c.phone) window.open(waLink(c.phone), '_blank', 'noopener'); return; }
      case 'client-copy': { e.stopPropagation(); const c = find('clients', id); if (!c || !c.phone) return; const n = c.phone.replace(/\D/g, ''); const done = () => toast(`Número copiado: ${c.phone}`); (navigator.clipboard ? navigator.clipboard.writeText(n) : Promise.reject()).then(done).catch(() => { const t = document.createElement('textarea'); t.value = n; document.body.append(t); t.select(); try { document.execCommand('copy'); done(); } catch (_) { toast(n); } t.remove(); }); return; }
      case 'client-del': { e.stopPropagation(); const c = find('clients', id); if (!c) return;
        const nOrd = get('orders').filter(o => o.clientId === id).length, nQ = get('quotes').filter(q => q.clientId === id).length;
        const extra = nOrd || nQ ? `<br><small>Ele tem ${[nOrd ? nOrd + ' pedido(s)' : '', nQ ? nQ + ' orçamento(s)' : ''].filter(Boolean).join(' e ')}. Eles <b>continuam no app</b>, com o nome do cliente.</small>` : '';
        confirmBox(`Excluir o cliente <b>${esc(c.name)}</b>?${extra}<br><small>O cadastro vai para a Lixeira e pode ser restaurado.</small>`, 'Excluir', true).then(ok => { if (ok) { removeById('clients', id); render(); toast('Cliente excluído. Está na Lixeira.'); } }); return; }
      case 'pay-new': return openPayment({ clientId: a.dataset.client || '' });
      case 'pay-del': if (await confirmBox('Apagar este pagamento?')) { removeById('payments', id); render(); } return;
      case 'cost-new': return openCost();
      case 'cost-edit': return openCost(id);
      case 'rem-new': return openReminder();
      case 'rem-edit': return openReminder(id);
      case 'rem-del': removeById('reminders', id); return render();
      case 'company-save': { const f = document.querySelector('[data-form=company]'), c = get('company'); f.querySelectorAll('[data-f]').forEach(i => { c[i.dataset.f] = i.value.trim(); }); put('company', c); return toast('Dados da empresa salvos.'); }
      case 'settings-save': {
        saveSettingsFromDom(); render(); return toast('Configurações salvas.');
      }
      case 'list-add': { const name = a.dataset.list, input = a.parentElement.querySelector('[data-new]'), v = input.value.trim(); if (!v) return toast('Digite o nome.'); saveListFromDom(name); const list = get(name); const item = { id: C.uid(name.slice(0, 3)), name: v }; if (name === 'services') Object.assign(item, { price: 0, active: true }); if (name === 'products') item.active = true; list.push(item); put(name, list); render(); autosaved('ok'); const ni = document.querySelector(`#page-config [data-list-card="${name}"] [data-new]`); if (ni) ni.focus(); return; }
      case 'list-save': saveListFromDom(a.dataset.list); render(); return toast('Salvo.');
      case 'list-del': {
        const name = a.dataset.list, list = saveListFromDom(name);
        if (name === 'stages') { if (list.length <= 2) return toast('O quadro precisa de pelo menos 2 etapas.'); if (get('orders').some(o => o.stageId === id && !C.orderDone(o))) return toast('Há pedidos nesta etapa. Mova-os antes de remover.'); }
        if (name === 'costCats' && get('costs').some(c => c.categoryId === id)) return toast('Há custos nesta categoria. Mude a categoria deles antes.');
        if (name === 'services' && get('jobs').some(j => (j.lines || []).some(l => l.serviceId === id))) return toast('Este serviço já foi usado. Desmarque “ativo” para escondê-lo.');
        put(name, list.filter(x => x.id !== id)); render(); return autosaved('ok');
      }
      case 'list-move': { const name = a.dataset.list, list = saveListFromDom(name), i = list.findIndex(x => x.id === id), j = i + Number(a.dataset.d); if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; put(name, list); render(); return autosaved('ok'); }
      case 'os-recover': { const n = recoverLostOS(); toast(n ? `${n} ordem(ns) de serviço recuperada(s). Confira tecido e detalhes, que não vêm do pedido.` : 'Nada para recuperar.'); return render(); }
      case 'ord-sort': { let so = { k: 'num', dir: 1 }; try { so = JSON.parse(localStorage.getItem('cm-local-ordsort')) || so; } catch (_) {} so = so.k === a.dataset.k ? { k: so.k, dir: -so.dir } : { k: a.dataset.k, dir: 1 }; try { localStorage.setItem('cm-local-ordsort', JSON.stringify(so)); } catch (_) {} return render(); }
      case 'force-resync': { if (!window.mmForceResync) return; toast('Baixando tudo da nuvem…'); window.mmForceResync().then(n => { toast(`✓ Aparelho atualizado com a nuvem (${n} partes).`); render(); }).catch(err => toast('Não deu: ' + err.message)); return; }
      case 'trash-restore': { const e = restoreTrash(id); if (e) { toast(`${trashLabel(e)} voltou da lixeira.`); render(); } return; }
      case 'drive-backup': {
        (async () => { const supa = window.mmSupabase && window.mmSupabase(); if (!supa) throw new Error('sem conexão com a nuvem');
          toast('Enviando backup para o Google Drive…'); const { data, error } = await supa.functions.invoke('backup-drive', { body: {} });
          if (error) { let msg = error.message; try { const j = await error.context.json(); msg = j.error || msg; } catch (_) {} throw new Error(msg); }
          toast(`✓ Backup salvo no Drive: ${data.file}`); })().catch(err => toast('Backup no Drive não funcionou: ' + err.message));
        return;
      }
      case 'backup-now': { if (window.mmBackupNow) window.mmBackupNow().then(() => { toast('Backup feito.'); render(); }).catch(err => toast(err.message)); return; }
      case 'backup-restore-auto': {
        (async () => {
          const where = a.dataset.where, bid = a.dataset.id;
          const payload = await window.mmBackupGet(where, where === 'nuvem' ? Number(bid) : bid);
          if (!(await confirmBox(`Voltar todos os dados para o backup de ${payload.createdAtLocal || payload.createdAt}? Isso vale para todos os aparelhos. Antes, o app guarda uma cópia de agora.`, 'Restaurar'))) return;
          try { await window.mmBackupNow(); } catch (_) {}
          await window.mmRestore(payload); toast('Dados restaurados.'); render();
        })().catch(err => toast('Não deu para restaurar: ' + err.message));
        return;
      }
      case 'backup-download': {
        const payload = window.mmBackupPayload(), blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = `${C.slug(app.name)}-backup-${today()}.json`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); return toast('Backup baixado.');
      }
      case 'recovery-save': {
        const supa = window.mmSupabase && window.mmSupabase(), email = (document.querySelector('[data-recovery]').value || '').trim().toLowerCase();
        if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Digite um e-mail válido.');
        if (!supa || (window.MM_SESSION || {}).offline) return toast('Precisa de internet para salvar o e-mail.');
        const { error } = await supa.rpc('malharia_set_recovery_email', { p_email: email });
        if (error) return toast('Não foi possível salvar: ' + error.message);
        window.MM_SESSION.recoveryEmail = email; render(); return toast(email ? 'E-mail salvo. Agora você pode recuperar o PIN por ele.' : 'E-mail removido.');
      }
      case 'invite-add': {
        const supa = window.mmSupabase(), username = C.slug(document.querySelector('[data-inv=username]').value), full_name = document.querySelector('[data-inv=full_name]').value.trim();
        if (username.length < 2) return toast('Digite o nome de usuário.');
        const email = (document.querySelector('[data-inv=email]').value || '').trim().toLowerCase();
        if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Confira o e-mail.');
        const row = { workspace: app.workspace, username, full_name, created_by: (window.MM_SESSION.user || {}).id };
        let { error } = await supa.from('malharia_invites').insert(email ? { ...row, recovery_email: email } : row);
        if (error && /recovery_email/.test(error.message)) { ({ error } = await supa.from('malharia_invites').insert(row)); if (!error) toast('Liberado, mas o e-mail não foi guardado: falta atualizar o banco.'); }
        if (error) return toast(/duplicate/i.test(error.message) ? 'Esse nome já foi liberado.' : error.message); toast(`Liberado: ${username}`); return render();
      }
      case 'invite-del': { const { error } = await window.mmSupabase().from('malharia_invites').delete().eq('workspace', app.workspace).eq('username', id); if (error) toast(error.message); return render(); }
      case 'user-email': {
        const cur = a.dataset.email || '', who = a.dataset.name || '';
        const m = modal({ title: `E-mail de ${who}`, body: `<form class="form"><label class="wide">E-mail pessoal (para recuperar o PIN)<input type="email" data-f="email" value="${esc(cur)}" placeholder="nome@gmail.com"></label></form>`, footer: '<button data-x="cancel">Cancelar</button><button class="primary" data-x="ok">Salvar</button>' });
        m.q('[data-x=cancel]').onclick = m.close;
        m.q('[data-x=ok]').onclick = async () => {
          const email = m.q('[data-f=email]').value.trim().toLowerCase();
          if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Confira o e-mail.');
          const supa = window.mmSupabase(), mine = id === ((window.MM_SESSION || {}).user || {}).id;
          const { error } = mine ? await supa.rpc('malharia_set_recovery_email', { p_email: email }) : await supa.rpc('malharia_admin_set_email', { p_user: id, p_email: email });
          if (error) return toast(/malharia_admin_set_email/.test(error.message) ? 'Falta atualizar o banco para salvar o e-mail de outra pessoa.' : error.message);
          if (mine && window.MM_SESSION) window.MM_SESSION.recoveryEmail = email;
          m.close(); toast('E-mail salvo.'); render();
        };
        return;
      }
      case 'user-del': if (await confirmBox('Tirar o acesso desta pessoa ao app?', 'Tirar acesso')) { const { error } = await window.mmSupabase().from('malharia_members').delete().eq('user_id', id); if (error) toast(error.message); render(); } return;
    }
  });
  document.addEventListener('change', async e => {
    const osSel = e.target.closest && e.target.closest('[data-os-status]');
    if (osSel) { const o = find('os', osSel.dataset.osStatus); if (o) { o.status = osSel.value; o.updatedAt = new Date().toISOString(); upsert('os', o); toast(`OS ${osNum(o.number)}: ${OS_STATUS[o.status].label}.`); render(); } return; }
    const t = e.target, ch = t.dataset.change;
    if (t.dataset.search) { ui.search[t.dataset.search] = t.value; return render(); }
    if (ch === 'order-stage') return setOrderStage(t.dataset.id, t.value);
    if (ch === 'ord-month') { ui.ordPeriod = t.value || 'todos'; return render(); }
    if (ch === 'job-status') { const j = find('jobs', t.dataset.id); if (j) { setJobStatus(j, t.value); upsert('jobs', j); render(); toast(`Situação: ${jobStatusLabel(t.value)}`); } return; }
    if (ch === 'rem-done') { const r = find('reminders', t.dataset.id); if (r) { r.done = t.checked; upsert('reminders', r); render(); } return; }
    if (ch === 'backup-restore') {
      const file = t.files && t.files[0]; if (!file) return;
      try {
        const payload = JSON.parse(await file.text());
        if (!(await confirmBox(`Restaurar o backup de ${payload.createdAtLocal || payload.createdAt}? Os dados atuais serão trocados pelos do arquivo em todos os aparelhos. Baixe um backup antes, se precisar.`, 'Restaurar'))) return;
        await window.mmRestore(payload); toast('Backup restaurado.');
      } catch (err) { toast('Falha ao restaurar: ' + err.message); } finally { t.value = ''; }
    }
  });
  let searchTimer;
  document.addEventListener('input', e => {
    const t = e.target; if (!t.dataset.search || t.tagName !== 'INPUT') return;
    clearTimeout(searchTimer); searchTimer = setTimeout(() => { ui.search[t.dataset.search] = t.value; const pos = t.selectionStart; render(); const again = document.querySelector(`#page-${ui.page} [data-search="${t.dataset.search}"]`); if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (_) {} } }, 220);
  });
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('kcard')) { e.preventDefault(); openOrder(e.target.dataset.id); } });

  // ======================= Início da sessão =======================
  window.addEventListener('cm-sync-status', e => { const el = $('syncStatus'); el.textContent = e.detail.message; el.dataset.state = e.detail.state; el.title = e.detail.message; });
  window.addEventListener('cm-cloud-dirty', e => { if (e.detail.count && navigator.onLine === false) { const el = $('syncStatus'); el.textContent = `Sem internet · ${e.detail.count} para enviar`; el.dataset.state = 'warning'; } });
  let started = false;
  // sugestões para o nome do produto (aparece ao digitar "matriz" ou "bordado")
  if (!document.getElementById('cmExtraModels')) document.body.insertAdjacentHTML('beforeend', '<datalist id="cmExtraModels"><option value="Matriz bordado"></option><option value="Matriz"></option><option value="Bordado"></option></datalist>');
  window.addEventListener('cm-auth-ready', e => {
    const d = e.detail;
    $('sideUser').innerHTML = `<b>${esc(d.fullName || d.username)}</b> · ${d.role === 'admin' ? 'administrador' : 'funcionário'}`;
    if (started) return; started = true;
    document.querySelectorAll('img.logo').forEach(i => { if (!window.CamomilaTheme) i.src = app.logo; }); document.querySelectorAll('#authLogo').forEach(i => { i.src = app.logoPrint || app.logo; });
    applyAreaColor(); buildNav();
    let last = 'inicio'; try { last = localStorage.getItem('cm-local-page') || 'inicio'; } catch (_) {}
    go(last);
    setTimeout(() => { if (!dailyCheer()) trialPopup(); }, 1200);
    setTimeout(() => { try { if (compactOrderNumbers()) render(); } catch (_) {} try { const n = mergeDuplicateClients(); if (n) { toast(`${n} cadastro(s) de cliente repetido(s) juntado(s) (mesmo telefone).`); render(); } } catch (e) { console.warn('Juntar clientes:', e); } }, 6000); // fecha buracos na numeração dos pedidos (depois de sincronizar)
    setInterval(() => { if (!document.querySelector('.modal')) window.camomilaRender(); }, 60000);
  });
  document.querySelectorAll('img.logo').forEach(i => { if (!window.CamomilaTheme) i.src = app.logo; }); document.querySelectorAll('#authLogo').forEach(i => { i.src = app.logoPrint || app.logo; });
})();
