/* CAMOMILA UNIFORMES — regras do app (datas, prazos, pagamentos, relatórios e avisos).
   Arquivo sem dependências: roda no navegador, no Node (testes) e na função de avisos do Supabase. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CamomilaCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------- Dinheiro ----------
  const cents = v => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
  const fromCents = c => Math.round(c) / 100;
  const round2 = v => fromCents(cents(v));
  /** Aceita "150", "150,5", "1.200,50", "1200.50", "R$ 1.200,50". */
  function parseMoney(input) {
    if (typeof input === 'number') return Number.isFinite(input) ? round2(input) : 0;
    let s = String(input || '').replace(/[R$\s]/g, '');
    if (!s) return 0;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? round2(n) : 0;
  }
  const brl = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const moneyInput = v => (Number(v) || 0).toFixed(2).replace('.', ',');

  // ---------- Datas (sempre AAAA-MM-DD, sem fuso) ----------
  function iso(value) {
    const s = String(value || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    const d = new Date(s + 'T12:00:00Z');
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : '';
  }
  function shift(date, days) { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
  function daysBetween(a, b) { return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 86400000); }
  const br = date => { const d = iso(date); return d ? d.split('-').reverse().join('/') : '—'; };
  const brShort = date => { const d = iso(date); return d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—'; };
  /** Data e hora de agora em Brasília. */
  function nowParts(now = new Date(), timeZone = 'America/Sao_Paulo') {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
  }

  // Feriados nacionais (inclui Carnaval, Sexta-feira Santa e Corpus Christi, como na START 2.11.8).
  function easter(year) {
    const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  const holidayCache = new Map();
  function nationalHolidays(year) {
    if (holidayCache.has(year)) return holidayCache.get(year);
    const fixed = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map(md => `${year}-${md}`);
    const e = easter(year);
    const list = new Set([...fixed, shift(e, -48), shift(e, -47), shift(e, -2), shift(e, 60)]);
    holidayCache.set(year, list);
    return list;
  }
  function isWorking(date, extra = []) {
    const day = new Date(date + 'T12:00:00Z').getUTCDay();
    if (day === 0 || day === 6) return false;
    if (nationalHolidays(Number(date.slice(0, 4))).has(date)) return false;
    return !extra.includes(date);
  }
  /** Soma n dias úteis (o 1º é o dia útil seguinte à data). n negativo volta. */
  function addWork(date, n, extra = []) {
    let d = date, count = 0;
    while (count < Math.abs(n)) { d = shift(d, n < 0 ? -1 : 1); if (isWorking(d, extra)) count++; }
    return d;
  }
  function defaultDue(orderDate, days = 7, extra = []) { const d = iso(orderDate); return d ? addWork(d, Math.max(0, Number(days) || 0), extra) : ''; }

  // ---------- Pedidos, serviços e pagamentos ----------
  const qtyOf = v => Math.max(0, Math.floor(Number(v) || 0));
  function itemsTotal(items = []) { return fromCents(items.reduce((s, it) => s + qtyOf(it.qty) * cents(it.unit), 0)); }
  function linesTotal(lines = []) { return fromCents(lines.reduce((s, l) => s + qtyOf(l.qty) * cents(l.price), 0)); }
  // Itens que NÃO são peça (matriz de bordado, só "bordado"…): o nome só tem essas palavras, em qualquer maiúscula/minúscula.
  // "Camisa polo com bordado" continua sendo peça (tem a palavra camisa). O item pode forçar com noPiece true/false.
  const NOPIECE_WORDS = new Set(['matriz', 'matrizes', 'bordado', 'bordados', 'bordada', 'bordadas', 'de', 'do', 'da', 'para', 'p']);
  function notPieceName(name) {
    const w = String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
    return w.length > 0 && w.some(x => /^(matriz|matrizes|bordad[oa]s?)$/.test(x)) && w.every(x => NOPIECE_WORDS.has(x));
  }
  function isPiece(x) { return x.noPiece === true ? false : x.noPiece === false ? true : !notPieceName(x.product); }
  function piecesOf(list = []) { return list.reduce((s, x) => s + (isPiece(x) ? qtyOf(x.qty) : 0), 0); }
  const orderTotal = o => itemsTotal(o.items);
  const jobTotal = j => linesTotal(j.lines);
  const orderDone = o => !!o.deliveredAt;
  const jobDone = j => j.status === 'entregue';
  const refKey = (type, id) => `${type}:${id}`;

  function paymentsFor(type, id, payments = [], upTo = '') {
    return payments.filter(p => p.refType === type && String(p.refId) === String(id) && (!upTo || iso(p.date) <= upTo));
  }
  function paidSum(list) { return fromCents(list.reduce((s, p) => s + cents(p.amount), 0)); }
  /** sem | entrada | parcial | pago */
  function paymentStatus(total, list = []) {
    const paid = paidSum(list);
    if (cents(total) > 0 && cents(paid) >= cents(total)) return 'pago';
    if (cents(paid) <= 0) return cents(total) > 0 ? 'sem' : 'pago';
    return list.every(p => p.kind === 'entrada') ? 'entrada' : 'parcial';
  }
  const paymentLabel = { sem: 'Sem pagamento', entrada: 'Entrada', parcial: 'Parcial', pago: 'Pago total' };

  /** Todas as "contas" (pedidos e serviços terceirizados) com total, pago e saldo. */
  function accounts(state, upTo = '') {
    const pays = state.payments || [];
    const fromOrders = (state.orders || []).filter(o => !upTo || (iso(o.date) && iso(o.date) <= upTo)).map(o => {
      const list = paymentsFor('order', o.id, pays, upTo), total = orderTotal(o), paid = paidSum(list);
      return { type: 'order', id: o.id, clientId: o.clientId, date: iso(o.date), due: iso(o.due), label: `Pedido ${o.number ? '#' + o.number : ''}`.trim(), total, paid, owed: Math.max(0, fromCents(cents(total) - cents(paid))), status: paymentStatus(total, list), payments: list, doc: o };
    });
    const fromJobs = (state.jobs || []).filter(j => !upTo || (iso(j.date) && iso(j.date) <= upTo)).map(j => {
      const list = paymentsFor('job', j.id, pays, upTo), total = jobTotal(j), paid = paidSum(list);
      return { type: 'job', id: j.id, clientId: j.clientId, date: iso(j.date), due: iso(j.due), label: `Terceirização ${j.number ? '#' + j.number : ''}`.trim(), total, paid, owed: Math.max(0, fromCents(cents(total) - cents(paid))), status: paymentStatus(total, list), payments: list, doc: j };
    });
    return fromOrders.concat(fromJobs);
  }

  /** Quem está devendo, do maior para o menor, com a data do último pagamento. */
  function receivables(state, upTo = '') {
    const byClient = new Map();
    for (const acc of accounts(state, upTo)) {
      if (cents(acc.owed) <= 0) continue;
      const row = byClient.get(acc.clientId) || { clientId: acc.clientId, owed: 0, oldestOpen: acc.date, lastPayment: '', accounts: [] };
      row.owed = fromCents(cents(row.owed) + cents(acc.owed));
      if (acc.date && (!row.oldestOpen || acc.date < row.oldestOpen)) row.oldestOpen = acc.date;
      row.accounts.push(acc);
      byClient.set(acc.clientId, row);
    }
    const pays = (state.payments || []).filter(p => !upTo || iso(p.date) <= upTo);
    for (const row of byClient.values()) {
      const last = pays.filter(p => String(p.clientId) === String(row.clientId)).map(p => iso(p.date)).filter(Boolean).sort().pop();
      row.lastPayment = last || '';
    }
    return [...byClient.values()].sort((a, b) => b.owed - a.owed);
  }

  // ---------- Custos ----------
  function monthEnd(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  /** Lança os custos mensais em cada mês do período (no mesmo dia do mês do primeiro lançamento). */
  function expandCosts(costs = [], from = '', to = '') {
    const out = [];
    for (const c of costs) {
      const start = iso(c.date); if (!start) continue;
      if (!c.recurring) { if ((!from || start >= from) && (!to || start <= to)) out.push({ ...c, occurrence: start }); continue; }
      const last = to || shift(start, 365 * 3);
      const stop = c.endMonth && /^\d{4}-\d{2}$/.test(c.endMonth) ? c.endMonth : '9999-12';
      let y = Number(start.slice(0, 4)), m = Number(start.slice(5, 7)); const day = Number(start.slice(8, 10));
      for (let guard = 0; guard < 600; guard++) {
        const ym = `${y}-${String(m).padStart(2, '0')}`;
        if (ym > stop) break;
        const d = `${ym}-${String(Math.min(day, monthEnd(y, m))).padStart(2, '0')}`;
        if (d > last) break;
        if (!from || d >= from) out.push({ ...c, occurrence: d, id: `${c.id}@${ym}` , baseId: c.id });
        m++; if (m > 12) { m = 1; y++; }
      }
    }
    return out.sort((a, b) => b.occurrence.localeCompare(a.occurrence));
  }

  // ---------- Períodos e relatório ----------
  function period(mode, reference) {
    const date = iso(reference); if (!date) throw Error('Data inválida.');
    const d = new Date(date + 'T12:00:00Z'), f = x => x.toISOString().slice(0, 10);
    if (mode === 'week') { const wd = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - wd); const from = f(d); d.setUTCDate(d.getUTCDate() + 6); return { from, to: f(d) }; }
    if (mode === 'month') { const y = d.getUTCFullYear(), m = d.getUTCMonth(); return { from: f(new Date(Date.UTC(y, m, 1, 12))), to: f(new Date(Date.UTC(y, m + 1, 0, 12))) }; }
    return { from: date, to: date };
  }
  const inRange = (date, from, to) => { const d = iso(date); return !!d && (!from || d >= from) && (!to || d <= to); };

  function report(state, from, to) {
    const pays = (state.payments || []).filter(p => inRange(p.date, from, to));
    const costs = expandCosts(state.costs || [], from, to);
    const cats = new Map((state.costCategories || []).map(c => [c.id, c.name]));
    const services = new Map((state.services || []).map(s => [s.id, s.name]));
    const clients = new Map((state.clients || []).map(c => [c.id, c.name]));
    const sum = list => fromCents(list.reduce((s, x) => s + cents(x.amount), 0));
    const group = (list, keyFn) => { const m = new Map(); for (const x of list) { const k = keyFn(x); m.set(k, fromCents(cents(m.get(k) || 0) + cents(x.amount))); } return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value); };
    const income = sum(pays), expense = sum(costs);
    const methods = ['pix', 'cartao', 'dinheiro', 'parcelado'];
    const byMethod = methods.map(k => ({ key: k, label: { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro', parcelado: 'Parcelado' }[k], value: sum(pays.filter(p => p.method === k)) }));
    const byOrigin = [{ key: 'order', label: 'Produção própria', value: sum(pays.filter(p => p.refType === 'order')) }, { key: 'job', label: 'Terceirização', value: sum(pays.filter(p => p.refType === 'job')) }];
    const byCategory = group(costs, c => cats.get(c.categoryId) || 'Sem categoria');
    // Produção: peças terceirizadas prontas/entregues e pedidos próprios entregues no período.
    const doneJobs = (state.jobs || []).filter(j => inRange(j.doneAt || j.deliveredAt, from, to));
    const doneOrders = (state.orders || []).filter(o => inRange(o.deliveredAt, from, to));
    const pieceGroup = (rows, keyFn) => { const m = new Map(); for (const [k, q] of rows) m.set(keyFn(k), (m.get(keyFn(k)) || 0) + q); return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value); };
    const serviceRows = doneJobs.flatMap(j => (j.lines || []).map(l => [services.get(l.serviceId) || l.name || 'Serviço', qtyOf(l.qty)]));
    const productRows = doneOrders.flatMap(o => (o.items || []).map(it => [it.product || 'Produto', qtyOf(it.qty)]));
    const clientRows = doneJobs.map(j => [j.clientId, piecesOf(j.lines)]).concat(doneOrders.map(o => [o.clientId, piecesOf(o.items)]));
    const receivableEnd = receivables(state, to).reduce((s, r) => s + cents(r.owed), 0);
    // Vendas: pedidos fechados no período (pela data do pedido), mesmo que só uma parte já tenha sido paga.
    const soldOrders = (state.orders || []).filter(o => inRange(o.date, from, to));
    const allPays = state.payments || [];
    const soldC = soldOrders.reduce((s, o) => s + cents(orderTotal(o)), 0);
    const soldPaidC = soldOrders.reduce((s, o) => s + Math.min(cents(orderTotal(o)), cents(paidSum(paymentsFor('order', o.id, allPays)))), 0);
    const soldByClient = (() => { const m = new Map(); for (const o of soldOrders) { const k = clients.get(o.clientId) || 'Cliente removido'; m.set(k, fromCents(cents(m.get(k) || 0) + cents(orderTotal(o)))); } return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value); })();
    return {
      sold: fromCents(soldC), soldCount: soldOrders.length, soldPieces: soldOrders.reduce((s, o) => s + piecesOf(o.items), 0),
      soldPaid: fromCents(soldPaidC), soldOpen: fromCents(soldC - soldPaidC), soldByClient,
      from, to, income, expense, balance: fromCents(cents(income) - cents(expense)),
      byMethod, byOrigin, byCategory,
      production: {
        total: serviceRows.concat(productRows).reduce((s, [, q]) => s + q, 0),
        byService: pieceGroup(serviceRows, k => k), byProduct: pieceGroup(productRows, k => k),
        byClient: pieceGroup(clientRows, k => clients.get(k) || 'Cliente removido'),
      },
      receivable: fromCents(receivableEnd), payments: pays, costs,
    };
  }

  // ---------- Avisos (no app e no celular) ----------
  function alerts(state, now, settings = {}) {
    const s = { notifyTime: '08:00', pendingDays: 7, holidays: [], ...settings };
    const today = now.date, out = [], clients = new Map((state.clients || []).map(c => [c.id, c.name]));
    const deadlineTime = now.time >= s.notifyTime;
    const items = (state.orders || []).filter(o => !orderDone(o)).map(o => ({ type: 'order', doc: o, label: `Pedido${o.number ? ' #' + o.number : ''}`, pieces: piecesOf(o.items) }))
      .concat((state.jobs || []).filter(j => !jobDone(j)).map(j => ({ type: 'job', doc: j, label: `Terceirização${j.number ? ' #' + j.number : ''}`, pieces: piecesOf(j.lines) })));
    for (const it of items) {
      const due = iso(it.doc.due); if (!due) continue;
      const who = clients.get(it.doc.clientId) || 'Cliente';
      const base = { refType: it.type, refId: it.doc.id, due, client: who, onlyAfter: s.notifyTime, ready: deadlineTime };
      if (due < today) out.push({ ...base, id: `late|${it.type}|${it.doc.id}|${today}`, kind: 'late', priority: 3, title: 'Pedido atrasado', body: `${it.label} de ${who} (${it.pieces} peças) venceu em ${br(due)}.` });
      else if (due === today) out.push({ ...base, id: `today|${it.type}|${it.doc.id}|${due}`, kind: 'today', priority: 2, title: 'Entrega hoje', body: `${it.label} de ${who} (${it.pieces} peças) é para hoje.` });
      else if (addWork(today, 1, s.holidays) >= due) out.push({ ...base, id: `soon|${it.type}|${it.doc.id}|${due}`, kind: 'soon', priority: 1, title: 'Entrega amanhã', body: `${it.label} de ${who} (${it.pieces} peças) vence em ${br(due)}.` });
    }
    const X = Math.max(1, Number(s.pendingDays) || 7);
    for (const r of receivables(state)) {
      const ref = r.lastPayment || r.oldestOpen; if (!ref) continue;
      const days = daysBetween(ref, today); if (days < X) continue;
      out.push({ id: `pay|${r.clientId}|${Math.floor(days / X)}`, kind: 'payment', priority: 1, refType: 'client', refId: r.clientId, client: clients.get(r.clientId) || 'Cliente', ready: deadlineTime, onlyAfter: s.notifyTime,
        title: 'Pagamento pendente', body: `${clients.get(r.clientId) || 'Cliente'} deve ${brl(r.owed)} há ${days} dias${r.lastPayment ? ' (último pagamento em ' + br(r.lastPayment) + ')' : ''}.` });
    }
    for (const rem of state.reminders || []) {
      if (rem.done || !iso(rem.date)) continue;
      const at = `${rem.date} ${rem.time || '08:00'}`, nowAt = `${today} ${now.time}`;
      if (at <= nowAt && rem.date >= shift(today, -1)) out.push({ id: `rem|${rem.id}|${at}`, kind: 'reminder', priority: 2, refType: 'reminder', refId: rem.id, ready: true, title: 'Lembrete', body: `${rem.time ? rem.time + ' · ' : ''}${rem.title}` });
    }
    return out.sort((a, b) => b.priority - a.priority);
  }

  // ---------- Áreas separadas: produção própria x terceirização ----------
  const AREAS = ['producao', 'terceirizacao'];
  const areaOfCost = c => c.area || 'producao';
  const areaOfReminder = r => r.area || 'producao';
  /** Só os dados de uma área. Clientes vão inteiros (servem para mostrar nomes). */
  function areaState(state, area) {
    const own = area === 'producao' ? 'order' : 'job';
    return {
      ...state,
      orders: area === 'producao' ? (state.orders || []) : [],
      jobs: area === 'terceirizacao' ? (state.jobs || []) : [],
      payments: (state.payments || []).filter(p => p.refType === own),
      costs: (state.costs || []).filter(c => areaOfCost(c) === area),
      reminders: (state.reminders || []).filter(r => areaOfReminder(r) === area),
    };
  }
  /** Avisos de cada área separados (pagamento pendente não junta as duas áreas). */
  function alertsByArea(state, now, settings) {
    return AREAS.flatMap(area => alerts(areaState(state, area), now, settings).map(a => ({ ...a, area, id: `${area}|${a.id}` }))).sort((a, b) => b.priority - a.priority);
  }

  // ---------- Utilidades ----------
  const uid = (p = 'id') => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  function nextNumber(list = []) { return list.reduce((m, x) => Math.max(m, Number(x.number) || 0), 0) + 1; }
  function slug(text) { return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 40); }

  return { notPieceName, isPiece, cents, fromCents, round2, parseMoney, brl, moneyInput, iso, shift, daysBetween, br, brShort, nowParts, easter, nationalHolidays, isWorking, addWork, defaultDue,
    qtyOf, itemsTotal, linesTotal, piecesOf, orderTotal, jobTotal, orderDone, jobDone, refKey, paymentsFor, paidSum, paymentStatus, paymentLabel, accounts, receivables,
    expandCosts, period, inRange, report, alerts, AREAS, areaOfCost, areaOfReminder, areaState, alertsByArea, uid, nextNumber, slug };
});
