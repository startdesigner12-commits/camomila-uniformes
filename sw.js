/* CAMOMILA UNIFORMES — service worker.
   - Guarda os arquivos do app no aparelho: abre rápido e funciona sem internet.
   - Troca de versão só quando a pessoa aperta "Atualizar agora" (mensagem "apply" do updates.js).
   - Mostra os avisos (push) mesmo com o app fechado. */
const PREFIX = 'camomila-app-', META = 'camomila-meta';

async function activeName() { try { const r = await (await caches.open(META)).match('active'); return r ? await r.text() : ''; } catch (_) { return ''; } }
async function setActive(name) { await (await caches.open(META)).put('active', new Response(name)); }

const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    // Guarda a versão que veio com o app (ou o instalador novo), se ela for mais nova que a guardada.
    let v = null; try { v = await (await fetch('version.json', { cache: 'no-store' })).json(); } catch (_) {}
    const cur = (await activeName()).replace(PREFIX, '');
    if (v && (!cur || newer(v.version, cur))) {
      try {
        const name = PREFIX + v.version, cache = await caches.open(name);
        const paths = ['./', 'index.html', 'sw.js', ...v.files.map(f => f.path)];
        await Promise.all(paths.map(p => fetch(p, { cache: 'no-store' }).then(r => r.ok ? cache.put(p, r) : null).catch(() => null)));
        if (!(await cache.match('index.html'))) throw new Error('incompleto');
        await setActive(name);
        for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== name) await caches.delete(k);
      } catch (_) { /* sem internet na primeira vez: tenta de novo na próxima */ }
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;            // Supabase, fontes etc.: direto da internet
  if (url.searchParams.has('cm-update') || url.pathname.endsWith('/version.json')) return; // verificação de versão: sempre da internet
  e.respondWith((async () => {
    const name = await activeName();
    if (name) {
      const cache = await caches.open(name);
      const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? (await cache.match('index.html')) || (await cache.match('./')) : null);
      if (hit) return hit;
    }
    try { return await fetch(req); }
    catch (err) { const c = name && await caches.open(name); const idx = c && await c.match('index.html'); if (req.mode === 'navigate' && idx) return idx; throw err; }
  })());
});

self.addEventListener('message', e => {
  const d = e.data || {}, port = e.ports && e.ports[0];
  if (d.type !== 'apply') return;
  e.waitUntil((async () => {
    const name = PREFIX + d.version;
    if (!(await caches.has(name))) { if (port) port.postMessage({ ok: false }); return; }
    const cache = await caches.open(name);
    // index.html e sw.js entram junto, para a versão nova abrir inteira
    await Promise.all(['index.html', 'sw.js'].map(async p => { if (!(await cache.match(p))) { try { const r = await fetch(p + '?cm-update=' + d.version, { cache: 'no-store' }); if (r.ok) await cache.put(p, r); } catch (_) {} } }));
    if (!(await cache.match('./')) && await cache.match('index.html')) await cache.put('./', await cache.match('index.html'));
    await setActive(name);
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== name) await caches.delete(k);
    if (port) port.postMessage({ ok: true });
  })());
});

self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Camomila Uniformes', { body: d.body || '', icon: 'assets/icon-192.png', badge: 'assets/icon-192.png', tag: d.tag, data: { url: d.url || './' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) if ('focus' in c) { try { c.navigate && target !== './' && await c.navigate(target); } catch (_) {} return c.focus(); }
    return self.clients.openWindow(target);
  })());
});
