/* Acesso por NOME + PIN de 6 dígitos.
   Por trás usa o login seguro do Supabase (o mesmo da START): o nome vira um e-mail interno
   (ex.: camomila.camila@login.camomila.app) que a pessoa nunca vê, e o PIN é a senha.
   Sem internet: entra com o mesmo nome e PIN do último acesso naquele aparelho (PIN guardado só como código protegido). */
(() => {
  'use strict';
  const cfg = window.START_CONFIG || {}, app = window.APP_CONFIG || {};
  const C = window.CamomilaCore;
  const LOCAL_MODE = !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY;
  const OFFLINE_KEY = 'cm-local-auth', REMEMBER_KEY = 'cm-local-remember';
  const $ = id => document.getElementById(id);
  let supa = null, unlocked = false, keptPin = '', keptUser = '', sessionInfo = null;

  const userSlug = v => C.slug(v);
  const emailFor = username => `${app.workspace}.${username}@${app.loginDomain}`;
  const validPin = pin => /^\d{6}$/.test(pin);

  function show(text, ok = false) { const m = $('authMessage'); m.textContent = text; m.hidden = !text; m.dataset.ok = ok ? '1' : ''; }
  const niceName = u => u.charAt(0).toUpperCase() + u.slice(1);
  const weakPin = pin => /^(\d)\1{5}$|^123456$|^654321$|^012345$/.test(pin);
  const WRONG = 'Nome ou PIN incorretos.';
  const WRONG_NEW = 'Nome ou PIN incorretos. Se você é novo aqui, peça para o administrador liberar o seu nome em Configurações › Usuários.';

  // ---- PIN protegido para entrar sem internet ----
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  async function pinHash(pin, saltB64) {
    const salt = saltB64 ? Uint8Array.from(atob(saltB64), c => c.charCodeAt(0)) : crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150000 }, key, 256);
    return { salt: b64(salt), hash: b64(bits) };
  }
  function readOffline() { try { return JSON.parse(localStorage.getItem(OFFLINE_KEY) || '{}') || {}; } catch { return {}; } }
  async function saveOffline(username, pin, info) {
    const all = readOffline(); const h = await pinHash(pin);
    all[username] = { ...h, ...info, savedAt: new Date().toISOString() };
    localStorage.setItem(OFFLINE_KEY, JSON.stringify(all));
  }
  async function checkOffline(username, pin) {
    const rec = readOffline()[username]; if (!rec) return null;
    const h = await pinHash(pin, rec.salt);
    return h.hash === rec.hash ? rec : null;
  }

  function remember(username) { localStorage.setItem(REMEMBER_KEY, username); }

  function unlock(detail) {
    sessionInfo = detail;
    window.MM_SESSION = detail;
    window.dispatchEvent(new CustomEvent('cm-auth-ready', { detail }));
    if (!unlocked) {
      unlocked = true;
      document.body.classList.remove('auth-locked');
      $('authGate').hidden = true;
      $('authPin').value = '';
      if (location.hash) history.replaceState(null, '', location.pathname);
    }
  }

  async function memberOf(user) {
    const { data, error } = await supa.from('malharia_members').select('workspace,username,full_name,role,recovery_email').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Este usuário não tem acesso a este app.');
    if (data.workspace !== app.workspace) throw new Error('Este usuário pertence a outra empresa.');
    return data;
  }

  async function onlineLogin(username, pin) {
    const { data, error } = await supa.auth.signInWithPassword({ email: emailFor(username), password: pin });
    if (error) throw error;
    const member = await memberOf(data.user);
    await saveOffline(username, pin, { userId: data.user.id, fullName: member.full_name, role: member.role });
    return { client: supa, user: data.user, workspace: app.workspace, username, fullName: member.full_name, role: member.role, recoveryEmail: member.recovery_email || '' };
  }

  const isNetworkError = e => navigator.onLine === false || /fetch|network|Failed to fetch|NetworkError|Load failed/i.test(String(e && (e.message || e)));
  function friendly(e) {
    const m = String(e && (e.message || e));
    if (/Invalid login credentials/i.test(m)) return 'Nome ou PIN incorretos.';
    if (/already registered|already exists/i.test(m)) return 'Esse nome de usuário já existe. Use "Já tenho acesso".';
    if (/não foi liberado|liberado/i.test(m)) return 'Este nome ainda não foi liberado. Peça ao administrador para cadastrar você em Configurações › Usuários.';
    if (/Email not confirmed/i.test(m)) return 'Falta desligar a confirmação de e-mail no Supabase (veja o LEIA-ME).';
    if (/rate limit|too many/i.test(m)) return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
    if (/Database error saving new user/i.test(m)) return 'Este nome ainda não foi liberado. Peça ao administrador para cadastrar você em Configurações › Usuários.';
    return m;
  }

  // Um formulário só: nome de usuário + PIN. Na primeira vez, o acesso é criado com esse nome e PIN.
  async function submit(e) {
    e.preventDefault(); show('');
    const username = userSlug($('authUser').value), pin = $('authPin').value.trim();
    if (username.length < 2) return show('Digite seu nome de usuário.');
    if (!validPin(pin)) return show('O PIN tem 6 números.');
    $('authSubmit').disabled = true;
    try {
      if (LOCAL_MODE) {
        if (!readOffline()[username]) {
          if (weakPin(pin)) throw new Error('Para criar seu acesso, escolha um PIN menos óbvio (evite 123456 ou números repetidos).');
          await saveOffline(username, pin, { fullName: niceName(username), role: 'admin' });
        }
        const rec = await checkOffline(username, pin);
        if (!rec) throw new Error(WRONG);
        remember(username);
        return unlock({ local: true, workspace: app.workspace, username, fullName: rec.fullName || niceName(username), role: rec.role || 'admin' });
      }
      try {
        if (!supa) throw new Error('NetworkError: biblioteca do Supabase não carregou');
        let info;
        try { info = await onlineLogin(username, pin); }
        catch (err) {
          if (!/Invalid login credentials/i.test(String(err && err.message))) throw err;
          // Não entrou: pode ser o primeiro acesso deste nome. Tenta criar.
          if (weakPin(pin)) throw new Error(WRONG);
          const { error } = await supa.auth.signUp({ email: emailFor(username), password: pin, options: { data: { workspace: app.workspace, username, full_name: niceName(username) } } });
          if (error) throw new Error(/already registered|already exists/i.test(error.message) ? WRONG : /Database error|liberado/i.test(error.message) ? WRONG_NEW : error.message);
          info = await onlineLogin(username, pin);
        }
        keptPin = pin; keptUser = username; remember(username);
        unlock(info);
      } catch (err) {
        if (isNetworkError(err)) {
          const rec = await checkOffline(username, pin);
          if (!rec) throw new Error('Sem internet. Para entrar sem internet, este aparelho precisa ter entrado uma vez com internet, com o mesmo nome e PIN.');
          keptPin = pin; keptUser = username; remember(username);
          unlock({ offline: true, workspace: app.workspace, username, fullName: rec.fullName, role: rec.role });
        } else throw err;
      }
    } catch (err) {
      console.error(err); show(friendly(err));
    } finally { $('authSubmit').disabled = false; }
  }

  // Entrou sem internet e a conexão voltou: faz o login seguro por trás e liga a sincronização.
  window.addEventListener('online', async () => {
    if (!sessionInfo || !sessionInfo.offline || !keptPin || !supa) return;
    try { unlock(await onlineLogin(keptUser, keptPin)); } catch (e) { console.warn('Reconexão:', e); }
  });

  window.mmLogout = async function () {
    try { if (supa) await supa.auth.signOut({ scope: 'local' }); } catch (_) {}
    try { $('authPin').value = ''; } catch (_) {}
    try { sessionStorage.removeItem('cm-splash'); } catch (_) {} // ao sair, a logo anima de novo antes da tela de entrar
    location.reload();
  };
  window.mmSupabase = () => supa;
  window.mmLocalMode = LOCAL_MODE;

  // ---- Esqueci o PIN: link por e-mail ----
  function showView(v) {
    show(''); document.querySelectorAll('.auth-hello,.auth-lead').forEach(e => { e.hidden = v !== 'login'; }); $('authForm').hidden = v !== 'login'; $('forgotForm').hidden = v !== 'forgot'; $('newPinForm').hidden = v !== 'newpin'; $('changePinForm').hidden = v !== 'change';
    if (v !== 'forgot') $('forgotSim').hidden = true;
    const focus = { login: 'authUser', forgot: 'forgotEmail', newpin: 'recUser', change: $('chUser').value ? 'chOld' : 'chUser' }[v]; setTimeout(() => $(focus).focus(), 30);
  }
  async function sendResetLink(e) {
    e.preventDefault(); show('');
    const email = $('forgotEmail').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return show('Digite um e-mail válido.');
    if (LOCAL_MODE) { $('forgotSim').hidden = false; return show('No modo de teste o e-mail não é enviado de verdade. Toque no botão abaixo para ver a página que o link abre.', true); }
    $('forgotSubmit').disabled = true;
    try {
      // O servidor escolhe o endereço do link pelo workspace (não confia em endereço vindo do aparelho).
      const r = await fetch(`${cfg.SUPABASE_URL}/functions/v1/recuperar-pin`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY, Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}` }, body: JSON.stringify({ email, workspace: app.workspace }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Não foi possível enviar agora.');
      show(j.message || 'Se esse e-mail estiver cadastrado, o link chega em instantes. Olhe também o spam.', true);
    } catch (err) { show(isNetworkError(err) ? 'Sem internet. Tente de novo quando a conexão voltar.' : friendly(err)); }
    finally { $('forgotSubmit').disabled = false; }
  }

  // ---- Página do link: confirma o usuário e cria o PIN novo ----
  let recoveryUser = '', recoveryLocal = false;
  function openRecoveryView(username, local) {
    recoveryUser = username || ''; recoveryLocal = !!local;
    showView('newpin'); $('recUser').value = ''; setTimeout(() => $('recUser').focus(), 40);
    $('newPinTitle').innerHTML = local
      ? 'Modo de teste: é esta página que abre quando a pessoa toca no link do e-mail. Digite seu nome de usuário e escolha um PIN novo.'
      : `Este link é do usuário <b>${recoveryUser.replace(/[<>&"]/g, '')}</b>. Confirme o nome e escolha um PIN novo de 6 números.`;
  }
  async function openRecovery(hash) {
    history.replaceState(null, '', location.pathname);
    showView('newpin'); $('newPinTitle').textContent = 'Conferindo o link…'; $('newPinSubmit').disabled = true;
    try {
      const { data, error } = await supa.auth.setSession({ access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token') || '' });
      if (error || !data.user) throw error || new Error('link');
      const m = await memberOf(data.user);
      openRecoveryView(m.username, false);
    } catch (err) { console.error(err); showView('login'); show('Esse link venceu ou já foi usado. Peça outro em "Esqueci o PIN".'); }
    finally { $('newPinSubmit').disabled = false; }
  }
  async function saveNewPin(e) {
    e.preventDefault(); show('');
    const username = userSlug($('recUser').value), pin = $('newPin').value.trim();
    if (username.length < 2) return show('Digite seu nome de usuário.');
    if (!recoveryLocal && username !== recoveryUser) return show('Esse nome não é o do link. Confira o nome de usuário (ele aparece logo acima).');
    if (recoveryLocal && !readOffline()[username]) return show('Não existe esse usuário neste aparelho. Confira o nome.');
    if (!validPin(pin)) return show('O PIN tem 6 números.');
    if (pin !== $('newPin2').value.trim()) return show('Os dois PINs não são iguais.');
    if (weakPin(pin)) return show('Escolha um PIN menos óbvio (evite 123456 ou números repetidos).');
    $('newPinSubmit').disabled = true;
    try {
      if (recoveryLocal) {
        const old = readOffline()[username] || {};
        await saveOffline(username, pin, { fullName: old.fullName || niceName(username), role: old.role || 'admin' });
        remember(username); $('authUser').value = username;
        return unlock({ local: true, workspace: app.workspace, username, fullName: old.fullName || niceName(username), role: old.role || 'admin' });
      }
      const { error } = await supa.auth.updateUser({ password: pin });
      if (error) throw error;
      // Desconecta todos os aparelhos que estavam com o PIN antigo; o PIN antigo guardado aqui deixa de valer.
      try { await supa.auth.signOut({ scope: 'global' }); } catch (_) {}
      const all = readOffline(); delete all[username]; localStorage.setItem(OFFLINE_KEY, JSON.stringify(all));
      remember(username); $('authUser').value = username;
      // Já entra com o PIN novo e deixa ele guardado: na próxima vez é só abrir o app e digitar o PIN novo.
      try {
        const info = await onlineLogin(username, pin);
        keptPin = pin; keptUser = username;
        unlock(info);
      } catch (err) { console.error(err); showView('login'); show('PIN novo salvo! Entre com ele.', true); $('authPin').focus(); }
    } catch (err) { console.error(err); show(/same|different/i.test(String(err.message)) ? 'O PIN novo precisa ser diferente do antigo.' : friendly(err)); }
    finally { $('newPinSubmit').disabled = false; $('newPin').value = $('newPin2').value = ''; }
  }
  // ---- Trocar PIN (sabe o PIN atual) ----
  async function changePin(e) {
    e.preventDefault(); show('');
    const username = userSlug($('chUser').value), oldPin = $('chOld').value.trim(), pin = $('chNew').value.trim();
    if (username.length < 2) return show('Digite seu nome de usuário.');
    if (!validPin(oldPin)) return show('O PIN atual tem 6 números.');
    if (!validPin(pin)) return show('O PIN novo tem 6 números.');
    if (pin !== $('chNew2').value.trim()) return show('Os dois PINs novos não são iguais.');
    if (pin === oldPin) return show('O PIN novo precisa ser diferente do atual.');
    if (weakPin(pin)) return show('Escolha um PIN menos óbvio (evite 123456 ou números repetidos).');
    $('chSubmit').disabled = true;
    const done = () => { $('chOld').value = $('chNew').value = $('chNew2').value = ''; remember(username); $('authUser').value = username; showView('login'); show('PIN trocado! Agora entre com o PIN novo.', true); setTimeout(() => $('authPin').focus(), 40); };
    try {
      if (LOCAL_MODE) {
        const rec = await checkOffline(username, oldPin); if (!rec) throw new Error(WRONG);
        await saveOffline(username, pin, { fullName: rec.fullName || niceName(username), role: rec.role || 'admin' });
        return done();
      }
      if (!supa) throw new Error('NetworkError');
      const { data, error } = await supa.auth.signInWithPassword({ email: emailFor(username), password: oldPin });
      if (error) throw error;
      await memberOf(data.user);
      const up = await supa.auth.updateUser({ password: pin });
      if (up.error) throw up.error;
      // os outros aparelhos que estavam com o PIN antigo precisam entrar de novo
      try { await supa.auth.signOut({ scope: 'global' }); } catch (_) {}
      const all = readOffline(); delete all[username]; localStorage.setItem(OFFLINE_KEY, JSON.stringify(all));
      done();
    } catch (err) {
      console.error(err);
      show(isNetworkError(err) ? 'Precisa de internet para trocar o PIN.' : /same|different/i.test(String(err && err.message)) ? 'O PIN novo precisa ser diferente do atual.' : friendly(err));
    } finally { $('chSubmit').disabled = false; }
  }
  async function cancelRecovery() {
    if (!recoveryLocal && supa) { try { await supa.auth.signOut({ scope: 'local' }); } catch (_) {} }
    recoveryUser = ''; showView('login');
  }

  async function boot() {
    const saved = localStorage.getItem(REMEMBER_KEY);
    if (saved) $('authUser').value = saved;
    $('authForm').addEventListener('submit', submit);
    $('authPinToggle').addEventListener('click', () => { const p = $('authPin'), reveal = p.type === 'password'; p.type = reveal ? 'text' : 'password'; $('authPinToggle').setAttribute('aria-pressed', String(reveal)); });
    $('authPin').addEventListener('input', ev => { ev.target.value = ev.target.value.replace(/\D/g, '').slice(0, 6); });
    $('authForgot').addEventListener('click', () => showView('forgot'));
    $('authChange').addEventListener('click', () => { $('chUser').value = $('authUser').value; showView('change'); });
    $('chBack').addEventListener('click', () => showView('login'));
    $('changePinForm').addEventListener('submit', changePin);
    $('forgotBack').addEventListener('click', () => showView('login'));
    $('forgotForm').addEventListener('submit', sendResetLink);
    $('newPinForm').addEventListener('submit', saveNewPin);
    $('newPinCancel').addEventListener('click', cancelRecovery);
    $('forgotSim').addEventListener('click', () => openRecoveryView('', true));
    ['newPin', 'newPin2', 'chOld', 'chNew', 'chNew2'].forEach(id => $(id).addEventListener('input', ev => { ev.target.value = ev.target.value.replace(/\D/g, '').slice(0, 6); }));
    const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
    if (!LOCAL_MODE && window.supabase) {
      supa = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'cm-local-sb-auth' } });
      try { await supa.auth.signOut({ scope: 'local' }); } catch (_) {} // sempre pede o PIN ao abrir
      if (hash.get('type') === 'recovery' && hash.get('access_token')) return openRecovery(hash);
    }
    if (hash.get('error_code') || hash.get('error')) {
      history.replaceState(null, '', location.pathname);
      show(/expired/i.test(hash.get('error_code') || '') ? 'Esse link venceu ou já foi usado. Peça outro em "Esqueci o PIN".' : 'Não foi possível usar esse link. Peça outro em "Esqueci o PIN".');
    }
    // Sempre pede o PIN: apaga qualquer PIN que o navegador tente preencher sozinho.
    const pinEl = $('authPin'); let typed = false;
    ['keydown', 'paste'].forEach(e => pinEl.addEventListener(e, () => { typed = true; }));
    const wipe = () => { if (!typed) pinEl.value = ''; };
    wipe(); [100, 400, 1000, 2000].forEach(ms => setTimeout(wipe, ms));
    ($('authUser').value ? pinEl : $('authUser')).focus();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
