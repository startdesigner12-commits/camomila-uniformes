/* Fotos fora do localStorage.
   Antes: cada foto (data:image…) ia dentro do orçamento, do pedido, da OS e de cada item → o espaço de ~5 MB do aparelho enchia
   ("exceeded the quota"). Agora: a foto é guardada UMA vez no IndexedDB do aparelho (espaço grande) e na nuvem (registro "im-…"),
   e os dados guardam só uma referência curta "cmimg:<código>". O app continua vendo a foto normal: get() troca a referência pela foto. */
(() => {
  'use strict';
  const MEM = new Map();
  const RX = /data:image\/[a-zA-Z+.-]+;base64,[A-Za-z0-9+/=]{800,}/g;
  const RF = /cmimg:[0-9a-f]{16}/g;
  const UPKEY = 'cm-local-imgup';
  const raw = { get: Storage.prototype.getItem.bind(localStorage), set: Storage.prototype.setItem.bind(localStorage) };
  function hash(s) {
    let a = 0x811c9dc5, b = 0x9747b28c ^ s.length;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 15; }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }
  let dbp;
  function db() { return dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('camomila-imgs', 1); r.onupgradeneeded = () => r.result.createObjectStore('im'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); }
  async function idbPut(k, v) { const d = await db(); return new Promise(res => { const t = d.transaction('im', 'readwrite'); t.objectStore('im').put(v, k); t.oncomplete = res; t.onerror = res; }); }
  async function idbLoad() {
    const d = await db();
    return new Promise(res => { const t = d.transaction('im').objectStore('im').openCursor(); t.onsuccess = () => { const c = t.result; if (c) { MEM.set(c.key, c.value); c.continue(); } else res(); }; t.onerror = () => res(); });
  }
  const upList = () => { try { return JSON.parse(raw.get(UPKEY) || '[]'); } catch { return []; } };
  const setUp = l => { try { raw.set(UPKEY, JSON.stringify([...new Set(l)])); } catch (_) {} };

  function pack(str) {
    if (typeof str !== 'string' || str.indexOf('data:image') < 0) return str;
    return str.replace(RX, m => {
      const r = 'cmimg:' + hash(m);
      if (!MEM.has(r)) { MEM.set(r, m); idbPut(r, m); setUp(upList().concat(r)); scheduleUpload(); }
      return r;
    });
  }
  const missing = new Set();
  function unpack(str) {
    if (typeof str !== 'string' || str.indexOf('cmimg:') < 0) return str;
    return str.replace(RF, r => { const v = MEM.get(r); if (v) return v; missing.add(r); scheduleFetch(); return r; });
  }
  const rerender = () => { try { window.camomilaRender && window.camomilaRender(); } catch (_) {} };

  let upT, upBusy = false;
  function scheduleUpload(ms = 1500) { clearTimeout(upT); upT = setTimeout(upload, ms); }
  async function upload() {
    const cloud = window.mmCloudRaw; if (!cloud || !cloud.ready()) return scheduleUpload(15000);
    if (upBusy) return; upBusy = true;
    try {
      for (const r of upList()) {
        const v = MEM.get(r); if (!v) { setUp(upList().filter(x => x !== r)); continue; }
        await cloud.put('im-' + r.slice(6), v);
        setUp(upList().filter(x => x !== r));
      }
    } catch (e) { console.warn('Envio de foto para a nuvem:', e); scheduleUpload(20000); }
    finally { upBusy = false; }
  }
  let fT, fBusy = false, fWait = 600;
  function scheduleFetch() { clearTimeout(fT); fT = setTimeout(fetchMissing, fWait); }
  async function fetchMissing() {
    const cloud = window.mmCloudRaw; if (!cloud || !cloud.ready() || fBusy || !missing.size) { if (missing.size) { fWait = 10000; scheduleFetch(); } return; }
    fBusy = true; const want = [...missing]; missing.clear();
    try {
      const rows = await cloud.get(want.map(r => 'im-' + r.slice(6)));
      let got = 0;
      for (const row of rows) { const r = 'cmimg:' + row.record_key.slice(3); if (typeof row.record_value === 'string') { MEM.set(r, row.record_value); idbPut(r, row.record_value); got++; } }
      if (got) rerender();
      fWait = 30000; // o que não veio (ainda não subiu do outro aparelho) tenta de novo mais tarde
    } catch (e) { console.warn('Baixar fotos:', e); want.forEach(r => missing.add(r)); fWait = 15000; }
    finally { fBusy = false; }
  }

  // Libera o espaço: troca as fotos já gravadas pelas referências (uma vez por aparelho, e de novo se algo antigo chegar).
  async function migrate() {
    await ready;
    let n = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!k || !k.startsWith('cm-')) continue;
      const v = raw.get(k); if (!v || v.indexOf('data:image') < 0) continue;
      try { localStorage.setItem(k, pack(v)); n++; } catch (e) { console.warn('Liberar espaço', k, e); }
    }
    if (n) { console.info('Fotos movidas para fora do localStorage:', n, 'registro(s)'); scheduleUpload(300); }
    return n;
  }

  const ready = idbLoad().catch(e => console.warn('Fotos do aparelho:', e)).then(() => { rerender(); });
  window.addEventListener('cm-cloud-ready', () => { scheduleUpload(500); if (missing.size) scheduleFetch(); migrate(); });
  window.CamomImgs = { pack, unpack, migrate, ready, count: () => MEM.size, pendingUp: () => upList().length };
})();
