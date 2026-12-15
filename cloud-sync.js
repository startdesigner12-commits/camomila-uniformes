/* Sincronização com a nuvem — adaptado do START DESIGN 2.12.0 (cloud-sync.js).
   Mesmo funcionamento: os dados ficam no aparelho (localStorage) e sobem para o Supabase.
   Sem internet, as alterações são anotadas e juntadas registro por registro quando a conexão volta.
   Diferença: os registros pertencem ao ESPAÇO da empresa (workspace), não a um usuário,
   para que funcionários vejam os mesmos dados no projeto Supabase da Camomila. */
(() => {
  'use strict';
  const TABLE = 'malharia_records';
  const FORMAT = 'MALHARIA-BACKUP';
  // Só chaves "cm-" são dados do app. "cm-local-" fica só neste aparelho (login offline, preferências da tela).
  const isDataKey = key => !!key && key.startsWith('cm-') && !key.startsWith('cm-local-');
  let client, user, workspace, ready = false, applyingRemote = false, pending = new Map(), flushTimer, channel, sessionActive = false;

  const DIRTY = 'cm-local-dirty';
  const rawGet = Storage.prototype.getItem.bind(localStorage), rawSet = Storage.prototype.setItem.bind(localStorage), rawRemove = Storage.prototype.removeItem.bind(localStorage);
  function readDirty() { try { const d = JSON.parse(rawGet(DIRTY) || '{}'); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } catch { return {}; } }
  function writeDirty(d) { try { if (Object.keys(d).length) rawSet(DIRTY, JSON.stringify(d)); else rawRemove(DIRTY); } catch (_) {} window.dispatchEvent(new CustomEvent('cm-cloud-dirty', { detail: { count: Object.keys(d).length } })); }
  const idOf = item => item && typeof item === 'object' && item.id != null ? String(item.id) : null;
  function recordDiff(oldValue, newValue) {
    try {
      const before = JSON.parse(oldValue ?? 'null'), after = JSON.parse(newValue ?? 'null');
      if (!Array.isArray(before) || !Array.isArray(after) || !after.every(idOf) || !before.every(idOf)) return null;
      const oldMap = new Map(before.map(x => [idOf(x), JSON.stringify(x)]));
      const newIds = new Set(after.map(idOf));
      return { ids: after.filter(x => oldMap.get(idOf(x)) !== JSON.stringify(x)).map(idOf), deleted: [...oldMap.keys()].filter(id => !newIds.has(id)) };
    } catch { return null; }
  }
  function markDirty(key, oldValue, newValue) {
    if (!sessionActive || applyingRemote || !isDataKey(key) || oldValue === newValue) return;
    const d = readDirty(), diff = newValue === null ? null : recordDiff(oldValue, newValue);
    if (!diff) d[key] = true;
    else if (d[key] !== true) {
      const cur = d[key] || { ids: [], deleted: [] };
      const ids = new Set(cur.ids), deleted = new Set(cur.deleted);
      diff.ids.forEach(id => { ids.add(id); deleted.delete(id); });
      diff.deleted.forEach(id => { deleted.add(id); ids.delete(id); });
      if (!ids.size && !deleted.size) return;
      d[key] = { ids: [...ids], deleted: [...deleted] };
    }
    writeDirty(d);
  }
  // Proteção: uma lista (pedidos, OS, orçamentos…) nunca perde de uma vez vários registros por causa de um aparelho.
  // Exclusão de verdade é uma por vez; "sumir" 4+ registros e 40%+ da lista só acontece por aparelho desatualizado/zerado.
  const parseList = v => { try { const a = JSON.parse(v ?? 'null'); return Array.isArray(a) ? a : null; } catch { return null; } };
  function bigLoss(fromList, toList) {
    if (!fromList || !toList) return false;
    const to = new Set(toList.map(idOf)), lost = fromList.filter(x => idOf(x) && !to.has(idOf(x))).length;
    return lost > 3 && lost >= fromList.filter(idOf).length * 0.4;
  }
  function union(primary, extra) { const have = new Set(primary.map(idOf).filter(Boolean)); return primary.concat(extra.filter(x => idOf(x) && !have.has(idOf(x)))); }
  function mergeRecords(remoteValue, localValue, info) {
    if (remoteValue == null) return localValue;
    const remote = parseList(remoteValue), local = parseList(localValue ?? '[]');
    if (!remote || !local) return info ? localValue : remoteValue;
    if (!info || info === true) return JSON.stringify(union(local, remote)); // sem saber o que mudou: junta, nunca apaga
    const localMap = new Map(local.filter(idOf).map(x => [idOf(x), x])), changed = new Set(info.ids);
    let removed = new Set(info.deleted);
    if (removed.size > 3 && removed.size >= remote.filter(idOf).length * 0.4) { console.warn('Exclusão em massa bloqueada', removed.size); removed = new Set(); }
    let out = remote.filter(x => !removed.has(idOf(x))).map(x => changed.has(idOf(x)) && localMap.has(idOf(x)) ? localMap.get(idOf(x)) : x);
    const present = new Set(out.map(idOf));
    out = local.filter(x => changed.has(idOf(x)) && !present.has(idOf(x))).concat(out);
    return JSON.stringify(out);
  }

  function status(message, state = '') {
    window.dispatchEvent(new CustomEvent('cm-sync-status', { detail: { message, state } }));
  }
  function snapshot() { const records = {}; for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (isDataKey(key)) records[key] = localStorage.getItem(key); } return records; }
  function rerender() { try { window.camomilaRender && window.camomilaRender(); } catch (e) { console.error(e); } }
  function queue(key, value) { if (!ready || applyingRemote || !isDataKey(key)) return; pending.set(key, value); clearTimeout(flushTimer); flushTimer = setTimeout(flush, 350); }
  async function flush() {
    if (!ready || !pending.size) return;
    const changes = [...pending]; pending.clear();
    let upserts = changes.filter(([, v]) => v !== null).map(([record_key, record_value]) => ({ workspace, record_key, record_value }));
    // Junta registro por registro com o que está na nuvem antes de enviar: se este aparelho estava com a lista antiga
    // (ex.: o celular não viu que o PC excluiu um pedido), ele não manda a lista velha inteira de volta.
    try {
      const dirty = readDirty(), keys = upserts.map(u => u.record_key);
      if (keys.length) {
        const { data, error } = await client.from(TABLE).select('record_key,record_value').eq('workspace', workspace).in('record_key', keys);
        if (error) throw error;
        const remote = new Map((data || []).map(r => [r.record_key, r.record_value]));
        upserts = upserts.filter(u => dirty[u.record_key] || !remote.has(u.record_key)).map(u => {
          if (!remote.has(u.record_key)) return u;
          const merged = mergeRecords(remote.get(u.record_key), u.record_value, dirty[u.record_key]);
          if (merged !== u.record_value && rawGet(u.record_key) === u.record_value) { applyingRemote = true; try { localStorage.setItem(u.record_key, merged); } finally { applyingRemote = false; } setTimeout(rerender, 0); }
          return { ...u, record_value: window.CamomImgs ? window.CamomImgs.pack(merged) : merged };
        });
      }
    } catch (e) { console.warn('Junção antes de enviar:', e); changes.forEach(([k, v]) => { if (!pending.has(k)) pending.set(k, v); }); clearTimeout(flushTimer); flushTimer = setTimeout(flush, 5000); return; }
    const removals = changes.filter(([, v]) => v === null).map(([k]) => k);
    try {
      if (upserts.length) { const { error } = await client.from(TABLE).upsert(upserts, { onConflict: 'workspace,record_key' }); if (error) throw error; }
      if (removals.length) { const { error } = await client.from(TABLE).delete().eq('workspace', workspace).in('record_key', removals); if (error) throw error; }
      const d = readDirty(); changes.forEach(([key]) => { if (!pending.has(key)) delete d[key]; }); writeDirty(d);
      status('Sincronizado', 'ready');
    } catch (error) {
      console.error('Sincronização:', error); status('Salvo no aparelho; aguardando internet', 'warning');
      changes.forEach(([k, v]) => { if (!pending.has(k)) pending.set(k, v); }); clearTimeout(flushTimer); flushTimer = setTimeout(flush, 5000);
    }
  }
  function patchStorage() {
    if (window.__mmStoragePatched) return;
    window.__mmStoragePatched = true;
    const set = localStorage.setItem.bind(localStorage), remove = localStorage.removeItem.bind(localStorage);
    // Fotos (data:image…) viram referência curta antes de gravar: o espaço do aparelho não enche mais (img-store.js).
    localStorage.setItem = (key, value) => { const k = String(key); let v = String(value); if (k.startsWith('cm-') && k !== 'cm-local-imgup' && window.CamomImgs) v = window.CamomImgs.pack(v); const before = rawGet(k); set(k, v); markDirty(k, before, v); queue(k, v); };
    localStorage.removeItem = key => { const k = String(key), before = rawGet(k); remove(key); markDirty(k, before, null); queue(k, null); };
  }
  async function hydrate() {
    status('Conferindo dados da nuvem…', 'loading');
    const { data, error } = await client.from(TABLE).select('record_key,record_value').eq('workspace', workspace).like('record_key', 'cm-%');
    if (error) throw error;
    const remote = new Map((data || []).filter(row => isDataKey(row.record_key)).map(row => [row.record_key, row.record_value])); // backups (bk-…) ficam só na nuvem
    const local = snapshot(), dirty = readDirty(), merged = new Map(), removeRemote = [];
    for (const [key, info] of Object.entries(dirty)) {
      if (!isDataKey(key)) continue;
      if (!(key in local)) { if (info === true && remote.has(key)) removeRemote.push(key); continue; }
      merged.set(key, mergeRecords(remote.get(key), local[key], info));
    }
    // Aparelho novo ou outro usuário entrou: dados locais que não são deste espaço são descartados.
    const owner = rawGet('cm-local-owner');
    const foreign = owner && owner !== workspace;
    applyingRemote = true;
    try {
      if (foreign) Object.keys(local).forEach(k => localStorage.removeItem(k));
      for (const [key, value] of remote) {
        if (merged.has(key) || removeRemote.includes(key)) continue;
        const l = !foreign && parseList(local[key]), r = parseList(value);
        if (l && r && bigLoss(l, r)) { merged.set(key, JSON.stringify(union(r, l))); console.warn('Nuvem com registros a menos em', key, '— mantidos os deste aparelho'); continue; }
        localStorage.setItem(key, value);
      }
      for (const [key, value] of merged) localStorage.setItem(key, value);
    } finally { applyingRemote = false; }
    rawSet('cm-local-owner', workspace);
    const uploads = (foreign ? [] : Object.entries(local).filter(([key]) => !remote.has(key) && !merged.has(key))).concat([...merged]).map(([record_key, record_value]) => ({ workspace, record_key, record_value }));
    if (uploads.length) { const { error: e2 } = await client.from(TABLE).upsert(uploads, { onConflict: 'workspace,record_key' }); if (e2) throw e2; }
    if (removeRemote.length) { const { error: e3 } = await client.from(TABLE).delete().eq('workspace', workspace).in('record_key', removeRemote); if (e3) throw e3; }
    const synced = Object.keys(dirty).length;
    writeDirty({});
    ready = true; rerender();
    window.dispatchEvent(new Event('cm-cloud-ready'));
    status(synced ? `Sincronizado (${synced} alteração(ões) feitas sem internet enviadas)` : 'Sincronizado', 'ready');
    setTimeout(() => autoBackup().catch(e => console.warn('Backup automático:', e)), 4000);
  }
  function subscribe() {
    if (channel) client.removeChannel(channel);
    channel = client.channel(`cm-records-${workspace}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: `workspace=eq.${workspace}` }, async payload => {
        const row = payload.new && payload.new.record_key ? payload.new : payload.old; if (!row || !row.record_key || !isDataKey(row.record_key)) return;
        if (pending.has(row.record_key)) return; // alteração local mais nova ainda vai subir
        let value = row.record_value;
        // Listas grandes chegam pelo aviso em tempo real SEM o conteúdo (limite do Supabase). Antes isso virava lista vazia na tela.
        // Agora o app busca o registro completo na nuvem.
        if (payload.eventType !== 'DELETE' && typeof value !== 'string') {
          const { data, error } = await client.from(TABLE).select('record_value').eq('workspace', workspace).eq('record_key', row.record_key).maybeSingle();
          if (error || !data || typeof data.record_value !== 'string') return;
          value = data.record_value;
        }
        if (payload.eventType === 'DELETE' && !row.record_key) return;
        if (pending.has(row.record_key)) return;
        if (payload.eventType !== 'DELETE' && bigLoss(parseList(rawGet(row.record_key)), parseList(value))) { console.warn('Atualização ignorada: apagaria vários registros de', row.record_key); status('Atualização de outro aparelho bloqueada (apagaria dados)', 'warning'); return; }
        applyingRemote = true;
        try { if (payload.eventType === 'DELETE') localStorage.removeItem(row.record_key); else localStorage.setItem(row.record_key, value); }
        finally { applyingRemote = false; }
        rerender(); status('Atualizado por outro aparelho', 'ready');
      }).subscribe();
  }
  async function start(detail) {
    sessionActive = true; patchStorage();
    workspace = detail.workspace;
    if (detail.local) { status('Modo de teste: dados só neste aparelho', 'warning'); window.CamomImgs && window.CamomImgs.migrate(); return; }
    if (detail.offline || !detail.client) { ready = false; window.CamomImgs && window.CamomImgs.migrate(); status('Sem internet: salvando no aparelho', 'warning'); return; }
    client = detail.client; user = detail.user;
    try { await preSyncCopy(); } catch (e) { console.warn('Cópia antes de sincronizar:', e); }
    try { await hydrate(); subscribe(); }
    catch (error) { console.error(error); status(navigator.onLine === false ? 'Sem internet: salvando no aparelho' : 'Sem conexão com a nuvem: salvando no aparelho', 'warning'); }
  }
  window.mmCloudRaw = {
    ready: () => !!(ready && client && workspace),
    put: async (record_key, record_value) => { const { error } = await client.from(TABLE).upsert([{ workspace, record_key, record_value }], { onConflict: 'workspace,record_key' }); if (error) throw error; },
    get: async keys => { const { data, error } = await client.from(TABLE).select('record_key,record_value').eq('workspace', workspace).in('record_key', keys); if (error) throw error; return data || []; }
  };
  window.mmCloudPendingCount = () => Object.keys(readDirty()).length;
  // Baixa tudo da nuvem de novo para este aparelho (depois de enviar o que estiver pendente e guardar uma cópia)
  window.mmForceResync = async () => {
    if (!ready || !client || !workspace) throw new Error('Sem conexão com a nuvem agora.');
    await flush();
    if (Object.keys(readDirty()).length) throw new Error('Ainda há alterações deste aparelho subindo para a nuvem. Tente de novo em alguns segundos.');
    try { await localBackup(true); } catch (_) {}
    const { data, error } = await client.from(TABLE).select('record_key,record_value').eq('workspace', workspace).like('record_key', 'cm-%');
    if (error) throw error;
    applyingRemote = true;
    try { for (const r of data || []) if (isDataKey(r.record_key)) { try { localStorage.setItem(r.record_key, r.record_value); } catch (e) { throw new Error('O espaço do app neste aparelho está cheio (' + (e.name || e.message) + ').'); } } }
    finally { applyingRemote = false; }
    rerender(); return (data || []).length;
  };
  window.mmLocalUsage = () => { let n = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + (localStorage.getItem(k) || '').length; } return n * 2; };
  window.addEventListener('online', () => { if (ready) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, 800); } else if (client && user) hydrate().then(subscribe).catch(e => console.error(e)); });
  window.addEventListener('cm-auth-ready', e => start(e.detail));

  // ---- Backup manual (arquivo) ----
  window.mmBackupPayload = function () {
    const records = snapshot();
    return { format: FORMAT, formatVersion: 1, app: (window.APP_CONFIG || {}).name, workspace, createdAt: new Date().toISOString(), createdAtLocal: new Date().toLocaleString('pt-BR'), recordCount: Object.keys(records).length, records };
  };
  // ---- Backups automáticos (1 cópia completa por dia, guarda 30 dias) ----
  // 1) Neste aparelho, no IndexedDB (espaço grande do navegador, separado dos dados) — funciona sempre.
  // 2) Na nuvem, na tabela malharia_backups (supabase/backups-automaticos.sql) — se a tabela ainda não existir, só pula.
  const KEEP = 30, BTABLE = 'malharia_backups';
  const dayStr = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function idb() { return new Promise((res, rej) => { const r = indexedDB.open('camomila-backups', 1); r.onupgradeneeded = () => r.result.createObjectStore('bk', { keyPath: 'key' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  async function idbAll() { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('bk').objectStore('bk').getAll(); t.onsuccess = () => res(t.result || []); t.onerror = () => rej(t.error); }); }
  async function idbPut(v) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('bk', 'readwrite'); t.objectStore('bk').put(v); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
  async function idbDel(k) { const db = await idb(); return new Promise(res => { const t = db.transaction('bk', 'readwrite'); t.objectStore('bk').delete(k); t.oncomplete = res; t.onerror = res; }); }
  async function localBackup(force) {
    const key = 'dia-' + dayStr(), all = await idbAll();
    if (!force && all.some(b => b.key === key)) return;
    const p = window.mmBackupPayload(); if (!p.recordCount) return;
    await idbPut({ key: force ? 'manual-' + new Date().toISOString() : key, at: new Date().toISOString(), payload: p });
    const days = (await idbAll()).sort((a, b) => (a.at < b.at ? 1 : -1));
    for (const b of days.slice(KEEP)) await idbDel(b.key);
  }
  async function cloudBackup(force) {
    if (!ready || !client || !workspace) return;
    const day = dayStr();
    if (!force) { const { data, error } = await client.from(BTABLE).select('day').eq('workspace', workspace).eq('day', day).limit(1); if (error) return; if (data && data.length) return; }
    const p = window.mmBackupPayload(); if (!p.recordCount) return;
    const { error } = await client.from(BTABLE).insert({ workspace, day, payload: JSON.stringify(p), records: p.recordCount, auto: !force });
    if (error) return;
    const { data: list } = await client.from(BTABLE).select('id,created_at').eq('workspace', workspace).order('created_at', { ascending: false });
    const old = (list || []).slice(KEEP).map(x => x.id); if (old.length) await client.from(BTABLE).delete().in('id', old);
  }
  // cópia do que está NESTE aparelho antes de puxar a nuvem (1 por dia): se a nuvem estiver errada, os dados daqui não se perdem
  async function preSyncCopy() {
    const recs = snapshot(); if (!Object.keys(recs).length) return;
    const key = 'antes-sync-' + dayStr(), all = await idbAll(); if (all.some(b => b.key === key)) return;
    const p = window.mmBackupPayload(); p.note = 'cópia do aparelho antes de sincronizar';
    await idbPut({ key, at: new Date().toISOString(), payload: p });
  }
  async function autoBackup() { try { await localBackup(false); } catch (e) { console.warn('Backup no aparelho:', e); } try { await cloudBackup(false); } catch (e) { console.warn('Backup na nuvem:', e); } }
  window.mmBackupNow = async () => { await localBackup(true); await cloudBackup(true); };
  window.mmBackupsList = async () => {
    const local = (await idbAll().catch(() => [])).map(b => ({ where: 'aparelho', id: b.key, at: b.at, records: b.payload.recordCount }));
    let cloud = [];
    if (ready && client) { const { data, error } = await client.from(BTABLE).select('id,created_at,records,auto').eq('workspace', workspace).order('created_at', { ascending: false }); if (!error) cloud = (data || []).map(b => ({ where: 'nuvem', id: b.id, at: b.created_at, records: b.records })); }
    return cloud.concat(local).sort((a, b) => (a.at < b.at ? 1 : -1));
  };
  window.mmBackupGet = async (where, id) => {
    if (where === 'aparelho') { const b = (await idbAll()).find(x => x.key === id); if (!b) throw new Error('Backup não encontrado.'); return b.payload; }
    const { data, error } = await client.from(BTABLE).select('payload').eq('id', id).single(); if (error) throw error; return JSON.parse(data.payload);
  };
  // também guarda uma cópia no aparelho mesmo sem internet (modo offline)
  window.addEventListener('cm-auth-ready', () => setTimeout(() => localBackup(false).catch(() => {}), 6000));
  window.mmRestore = async function (payload) {
    if (payload.format !== FORMAT || !payload.records || typeof payload.records !== 'object') throw new Error('Este arquivo não é um backup válido do app.');
    const records = Object.entries(payload.records).filter(([k, v]) => isDataKey(k) && typeof v === 'string');
    if (ready && client) {
      const { error } = await client.from(TABLE).delete().eq('workspace', workspace).like('record_key', 'cm-%'); if (error) throw error;
      if (records.length) { const { error: e2 } = await client.from(TABLE).upsert(records.map(([record_key, record_value]) => ({ workspace, record_key, record_value })), { onConflict: 'workspace,record_key' }); if (e2) throw e2; }
    }
    applyingRemote = !ready ? false : true;
    try { Object.keys(snapshot()).forEach(k => localStorage.removeItem(k)); records.forEach(([k, v]) => localStorage.setItem(k, v)); } finally { applyingRemote = false; }
    rerender();
  };
})();
