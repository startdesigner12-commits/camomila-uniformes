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
  function mergeRecords(remoteValue, localValue, info) {
    if (info === true || remoteValue == null) return localValue;
    try {
      const remote = JSON.parse(remoteValue), local = JSON.parse(localValue ?? '[]');
      if (!Array.isArray(remote) || !Array.isArray(local)) return localValue;
      const localMap = new Map(local.filter(idOf).map(x => [idOf(x), x])), changed = new Set(info.ids), removed = new Set(info.deleted);
      let out = remote.filter(x => !removed.has(idOf(x))).map(x => changed.has(idOf(x)) && localMap.has(idOf(x)) ? localMap.get(idOf(x)) : x);
      const present = new Set(out.map(idOf));
      out = local.filter(x => changed.has(idOf(x)) && !present.has(idOf(x))).concat(out);
      return JSON.stringify(out);
    } catch { return localValue; }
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
      const dirty = readDirty(), lists = upserts.filter(u => dirty[u.record_key] && dirty[u.record_key] !== true);
      if (lists.length) {
        const { data, error } = await client.from(TABLE).select('record_key,record_value').eq('workspace', workspace).in('record_key', lists.map(u => u.record_key));
        if (!error && data) {
          const remote = new Map(data.map(r => [r.record_key, r.record_value]));
          upserts = upserts.map(u => {
            const info = dirty[u.record_key]; if (!info || info === true || !remote.has(u.record_key)) return u;
            const merged = mergeRecords(remote.get(u.record_key), u.record_value, info);
            if (merged !== u.record_value && rawGet(u.record_key) === u.record_value) { applyingRemote = true; try { localStorage.setItem(u.record_key, merged); } finally { applyingRemote = false; } setTimeout(rerender, 0); }
            return { ...u, record_value: merged };
          });
        }
      }
    } catch (e) { console.warn('Junção antes de enviar:', e); }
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
    localStorage.setItem = (key, value) => { const k = String(key), before = rawGet(k); set(key, value); markDirty(k, before, String(value)); queue(k, String(value)); };
    localStorage.removeItem = key => { const k = String(key), before = rawGet(k); remove(key); markDirty(k, before, null); queue(k, null); };
  }
  async function hydrate() {
    status('Conferindo dados da nuvem…', 'loading');
    const { data, error } = await client.from(TABLE).select('record_key,record_value').eq('workspace', workspace);
    if (error) throw error;
    const remote = new Map((data || []).map(row => [row.record_key, row.record_value]));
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
      for (const [key, value] of remote) if (!merged.has(key) && !removeRemote.includes(key)) localStorage.setItem(key, value);
      for (const [key, value] of merged) localStorage.setItem(key, value);
    } finally { applyingRemote = false; }
    rawSet('cm-local-owner', workspace);
    const uploads = (foreign ? [] : Object.entries(local).filter(([key]) => !remote.has(key) && !merged.has(key))).concat([...merged]).map(([record_key, record_value]) => ({ workspace, record_key, record_value }));
    if (uploads.length) { const { error: e2 } = await client.from(TABLE).upsert(uploads, { onConflict: 'workspace,record_key' }); if (e2) throw e2; }
    if (removeRemote.length) { const { error: e3 } = await client.from(TABLE).delete().eq('workspace', workspace).in('record_key', removeRemote); if (e3) throw e3; }
    const synced = Object.keys(dirty).length;
    writeDirty({});
    ready = true; rerender();
    status(synced ? `Sincronizado (${synced} alteração(ões) feitas sem internet enviadas)` : 'Sincronizado', 'ready');
  }
  function subscribe() {
    if (channel) client.removeChannel(channel);
    channel = client.channel(`cm-records-${workspace}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: `workspace=eq.${workspace}` }, payload => {
        const row = payload.new && payload.new.record_key ? payload.new : payload.old; if (!row || !row.record_key) return;
        if (pending.has(row.record_key)) return; // alteração local mais nova ainda vai subir
        applyingRemote = true;
        try { if (payload.eventType === 'DELETE') localStorage.removeItem(row.record_key); else localStorage.setItem(row.record_key, row.record_value); }
        finally { applyingRemote = false; }
        rerender(); status('Atualizado por outro aparelho', 'ready');
      }).subscribe();
  }
  async function start(detail) {
    sessionActive = true; patchStorage();
    workspace = detail.workspace;
    if (detail.local) { status('Modo de teste: dados só neste aparelho', 'warning'); return; }
    if (detail.offline || !detail.client) { ready = false; status('Sem internet: salvando no aparelho', 'warning'); return; }
    client = detail.client; user = detail.user;
    try { await hydrate(); subscribe(); }
    catch (error) { console.error(error); status(navigator.onLine === false ? 'Sem internet: salvando no aparelho' : 'Sem conexão com a nuvem: salvando no aparelho', 'warning'); }
  }
  window.mmCloudPendingCount = () => Object.keys(readDirty()).length;
  window.addEventListener('online', () => { if (ready) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, 800); } else if (client && user) hydrate().then(subscribe).catch(e => console.error(e)); });
  window.addEventListener('cm-auth-ready', e => start(e.detail));

  // ---- Backup manual (arquivo) ----
  window.mmBackupPayload = function () {
    const records = snapshot();
    return { format: FORMAT, formatVersion: 1, app: (window.APP_CONFIG || {}).name, workspace, createdAt: new Date().toISOString(), createdAtLocal: new Date().toLocaleString('pt-BR'), recordCount: Object.keys(records).length, records };
  };
  window.mmRestore = async function (payload) {
    if (payload.format !== FORMAT || !payload.records || typeof payload.records !== 'object') throw new Error('Este arquivo não é um backup válido do app.');
    const records = Object.entries(payload.records).filter(([k, v]) => isDataKey(k) && typeof v === 'string');
    if (ready && client) {
      const { error } = await client.from(TABLE).delete().eq('workspace', workspace); if (error) throw error;
      if (records.length) { const { error: e2 } = await client.from(TABLE).upsert(records.map(([record_key, record_value]) => ({ workspace, record_key, record_value })), { onConflict: 'workspace,record_key' }); if (e2) throw e2; }
    }
    applyingRemote = !ready ? false : true;
    try { Object.keys(snapshot()).forEach(k => localStorage.removeItem(k)); records.forEach(([k, v]) => localStorage.setItem(k, v)); } finally { applyingRemote = false; }
    rerender();
  };
})();
