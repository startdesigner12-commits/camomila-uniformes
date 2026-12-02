// Função "recuperar-pin" (Supabase Edge Function) da Camomila Uniformes.
// Recebe { email, workspace }, acha quem cadastrou esse e-mail naquele espaço, gera um link seguro de troca de senha
// do Supabase que abre o app CERTO (escolhido aqui pelo workspace, nunca pelo aparelho) e manda o e-mail.
//
// Segredos (Supabase › Edge Functions › Secrets) — use UM dos dois serviços de e-mail:
//   Brevo (não precisa de domínio próprio; o remetente é um e-mail verificado na Brevo, ex.: o Gmail da Camomila):
//     BREVO_API_KEY    chave da API da Brevo
//     EMAIL_FROM       ex.: "Camomila Uniformes <uniformescamomila@gmail.com>"
//   Resend (precisa de domínio verificado):
//     RESEND_API_KEY   chave da conta Resend
//     EMAIL_FROM       ex.: "Camomila Uniformes <app@seudominio.com.br>"
//   (SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem sozinhos nas funções do Supabase)
// Opcional: APPS_JSON para trocar/adicionar apps sem mexer no código (mesmo formato do objeto APPS abaixo).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { recoveryEmail } from './email.js';

type AppInfo = { name: string; short: string; url: string; logo: string; color: string; text: string; bar?: string; bg: string; from?: string };
const APPS: Record<string, AppInfo> = {
  camomila: { name: 'Camomila Uniformes', short: 'Camomila', url: 'https://startdesigner12-commits.github.io/camomila-uniformes/', logo: 'assets/logo-print.png', color: '#f5c518', text: '#2a2420', bar: 'linear-gradient(90deg,#f5c518 0 50%,#6aa531 50% 100%)', bg: '#faf5ea' },
};
try { Object.assign(APPS, JSON.parse(Deno.env.get('APPS_JSON') || '{}')); } catch (_) { /* ignora APPS_JSON inválido */ }

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
// Resposta igual exista ou não o e-mail (para ninguém descobrir quais e-mails estão cadastrados).
const SENT = { message: 'Se esse e-mail estiver cadastrado, o link chega em instantes. Olhe também a caixa de spam.' };

// Envia pela Brevo (se BREVO_API_KEY existir) ou pela Resend.
async function sendMail(m: { from: string; to: string; subject: string; html: string; text: string }) {
  const brevo = Deno.env.get('BREVO_API_KEY');
  if (brevo) {
    const fm = /^(.*?)\s*<([^>]+)>$/.exec(m.from), sender = fm ? { name: fm[1].replace(/"/g, '').trim(), email: fm[2] } : { email: m.from };
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST', headers: { 'api-key': brevo, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender, to: [{ email: m.to }], subject: m.subject, htmlContent: m.html, textContent: m.text }),
    });
    if (!r.ok) throw new Error(`Brevo ${r.status}: ${await r.text()}`);
    return;
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: m.from, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Método não permitido.' });
  let body: { email?: string; workspace?: string } = {};
  try { body = await req.json(); } catch (_) { return reply(400, { error: 'Pedido inválido.' }); }
  const email = String(body.email || '').trim().toLowerCase(), workspace = String(body.workspace || '').trim().toLowerCase();
  const app = APPS[workspace];
  if (!app) return reply(400, { error: 'App não reconhecido.' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return reply(400, { error: 'Digite um e-mail válido.' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: members, error } = await admin.from('malharia_members').select('user_id,username,full_name').eq('workspace', workspace).ilike('recovery_email', email);
  if (error) { console.error(error); return reply(500, { error: 'Não foi possível enviar agora. Tente de novo em alguns minutos.' }); }

  for (const m of members || []) {
    try {
      const { data: u, error: ue } = await admin.auth.admin.getUserById(m.user_id);
      if (ue || !u?.user?.email) throw ue || new Error('usuário sem login');
      const { data: link, error: le } = await admin.auth.admin.generateLink({ type: 'recovery', email: u.user.email, options: { redirectTo: app.url } });
      if (le || !link?.properties?.action_link) throw le || new Error('link não gerado');
      const mail = recoveryEmail({ app, username: m.username, fullName: m.full_name, link: link.properties.action_link, logoUrl: `${app.url.replace(/\/$/, '')}/${app.logo}` });
      await sendMail({ from: app.from || Deno.env.get('EMAIL_FROM') || '', to: email, subject: mail.subject, html: mail.html, text: mail.text });
    } catch (e) { console.error('recuperar-pin', workspace, m.username, e); }
  }
  return reply(200, SENT);
});
