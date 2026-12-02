/* Avisos no celular e no PC.
   - Com o Supabase configurado: o aparelho se inscreve para receber avisos "push", que chegam mesmo com o app fechado
     (enviados pela função send-reminders do Supabase a cada 15 minutos).
   - Sem push (modo de teste ou aparelho sem suporte): avisa enquanto o app estiver aberto.
   iPhone/iPad: só recebe depois de "Adicionar à Tela de Início" e abrir o app por lá (iOS 16.4 ou mais novo). */
(() => {
  'use strict';
  const cfg = window.START_CONFIG || {}, app = window.APP_CONFIG || {};
  const SHOWN = 'cm-local-shown';
  const supported = 'serviceWorker' in navigator && 'Notification' in window && window.isSecureContext;
  const pushCapable = supported && 'PushManager' in window;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let reg = null;

  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(r => { reg = r; }).catch(e => console.warn('Service worker:', e)));
  }
  const ready = async () => reg || (reg = await navigator.serviceWorker.ready);
  function b64ToBytes(b64) { const pad = '='.repeat((4 - b64.length % 4) % 4), s = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)); }
  const cloud = () => { const s = window.MM_SESSION || {}; return !s.local && window.mmSupabase && window.mmSupabase(); };

  async function currentSub() { if (!pushCapable) return null; try { return await (await ready()).pushManager.getSubscription(); } catch { return null; } }

  async function enable() {
    if (!supported) throw new Error('Este navegador não aceita avisos.');
    if (isIOS && !standalone) throw new Error('No iPhone/iPad, primeiro adicione o app à Tela de Início (botão Compartilhar › Adicionar à Tela de Início) e abra por lá.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Os avisos foram bloqueados. Libere nas configurações do navegador/celular.');
    const supa = cloud();
    if (supa && pushCapable && cfg.VAPID_PUBLIC_KEY) {
      const r = await ready();
      let sub = await r.pushManager.getSubscription();
      if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(cfg.VAPID_PUBLIC_KEY) });
      const s = window.MM_SESSION;
      const { error } = await supa.from('malharia_push_subscriptions').upsert({ endpoint: sub.endpoint, user_id: s.user.id, workspace: app.workspace, subscription: sub.toJSON(), device: navigator.userAgent.slice(0, 180) }, { onConflict: 'endpoint' });
      if (error) throw error;
      return 'push';
    }
    return 'local';
  }
  async function disable() {
    const sub = await currentSub(); if (!sub) return;
    const supa = cloud(); if (supa) await supa.from('malharia_push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
  async function test() {
    const r = await ready();
    await r.showNotification(app.name, { body: 'Teste: os avisos estão funcionando neste aparelho.', icon: 'assets/icon-192.png', badge: 'assets/icon-192.png', tag: 'teste' });
  }

  async function renderPanel(el) {
    const perm = supported ? Notification.permission : 'unsupported', sub = await currentSub();
    const hasPush = !!sub && !!cloud();
    let state;
    if (!supported) state = 'Este navegador não aceita avisos. Use o Chrome no Android/PC ou o app na Tela de Início do iPhone.';
    else if (isIOS && !standalone) state = '<b>iPhone/iPad:</b> para receber avisos, toque em Compartilhar › <b>Adicionar à Tela de Início</b>, abra o app pelo ícone novo e volte aqui.';
    else if (perm === 'denied') state = 'Os avisos estão <b>bloqueados</b> neste aparelho. Libere nas configurações do navegador ou do celular.';
    else if (hasPush) state = '✅ <b>Ligados.</b> Este aparelho recebe avisos mesmo com o app fechado.';
    else if (perm === 'granted') state = (cloud() && !cfg.VAPID_PUBLIC_KEY) ? '⚠ Avisos liberados, mas o push ainda não foi configurado no servidor (falta a chave VAPID). Por enquanto avisa só com o app aberto.' : (cloud() ? 'Avisos liberados. Toque em “Ligar avisos” para receber também com o app fechado.' : 'Avisos liberados: este aparelho avisa enquanto o app estiver aberto (modo de teste).');
    else state = 'Desligados neste aparelho.';
    el.innerHTML = `<div class="notice">${state}</div><div class="actions">${supported && !(isIOS && !standalone) && perm !== 'denied' && !hasPush ? '<button class="primary" data-push="on">Ligar avisos</button>' : ''}${hasPush ? '<button data-push="off">Desligar neste aparelho</button>' : ''}${perm === 'granted' ? '<button data-push="test">Testar aviso</button>' : ''}</div><p class="hint">Cada aparelho (celular, PC) precisa ligar os avisos uma vez.</p>`;
    el.querySelectorAll('[data-push]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { const k = b.dataset.push; if (k === 'on') await enable(); if (k === 'off') await disable(); if (k === 'test') await test(); }
      catch (e) { alert(e.message); }
      renderPanel(el);
    });
  }

  // Avisos com o app aberto (quando não há push neste aparelho).
  function readShown() { try { return JSON.parse(localStorage.getItem(SHOWN) || '[]'); } catch { return []; } }
  async function localTick() {
    if (!supported || Notification.permission !== 'granted' || !window.mmCurrentAlerts || !window.MM_SESSION) return;
    if (await currentSub() && cloud()) return; // o servidor manda
    const shown = readShown(), set = new Set(shown), fresh = window.mmCurrentAlerts().filter(a => a.ready !== false && !set.has(a.id));
    if (!fresh.length) return;
    const r = await ready();
    for (const a of fresh.slice(0, 3)) await r.showNotification(`${a.area === 'terceirizacao' ? 'Terceirização' : 'Produção'} · ${a.title}`, { body: a.body, tag: a.id, icon: 'assets/icon-192.png', badge: 'assets/icon-192.png', data: { url: './' } });
    if (fresh.length > 3) await r.showNotification(app.name, { body: `Mais ${fresh.length - 3} avisos no app.`, tag: 'mais', icon: 'assets/icon-192.png' });
    localStorage.setItem(SHOWN, JSON.stringify(shown.concat(fresh.map(a => a.id)).slice(-400)));
  }
  window.addEventListener('cm-auth-ready', () => { setTimeout(localTick, 4000); setInterval(localTick, 60000); });

  window.CamomilaPush = { enable, disable, test, renderPanel };
})();
