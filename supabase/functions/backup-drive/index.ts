// Camomila Uniformes — backup diário no Google Drive (pasta "Camomila" do cadubcciifma@gmail.com).
// Só o app da Camomila (workspace "camomila"). Não mistura com nenhum outro app.
// Publicar pelo painel: Edge Functions > Deploy a new function > Via Editor > nome: backup-drive > colar este arquivo > Deploy.
// Depois, na função: desligar "Verify JWT with legacy secret".
// Segredos (Edge Functions > Secrets):
//   GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_REFRESH_TOKEN  (autorizados com cadubcciifma@gmail.com)
// Sem senha de agendamento: chamada sem login faz no máximo 1 backup por dia. O administrador logado pode forçar pelo botão do app.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const WORKSPACE = 'camomila';
// pasta "Camomila" no Drive do cadubcciifma@gmail.com (pode trocar pelo segredo CAMOMILA_DRIVE_FOLDER)
const FOLDER = Deno.env.get('CAMOMILA_DRIVE_FOLDER') || '1umzyXG264huBzLPTN4SYHFiQInQROVy1';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const env = (n: string) => { const v = Deno.env.get(n); if (!v) throw new Error(`Falta o segredo ${n}`); return v; };
const stamp = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Fortaleza' }).replace(/[: ]/g, '-');

async function googleToken() {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('GOOGLE_DRIVE_CLIENT_ID'), client_secret: env('GOOGLE_DRIVE_CLIENT_SECRET'), refresh_token: env('GOOGLE_DRIVE_REFRESH_TOKEN'), grant_type: 'refresh_token' }) });
  const j = await r.json(); if (!r.ok || !j.access_token) throw new Error(`Google: ${j.error_description || j.error || r.status}`);
  return j.access_token as string;
}
async function upload(token: string, folder: string, name: string, content: string) {
  const boundary = `camomila-${crypto.randomUUID()}`;
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, mimeType: 'application/json', parents: [folder] })}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${content}\r\n--${boundary}--`;
  const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
  const j = await r.json(); if (!r.ok) throw new Error(`Google Drive: ${j.error?.message || r.status}`); return j;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
    const auth = req.headers.get('Authorization') || '';
    let isAdmin = false;
    if (auth.startsWith('Bearer ')) {
      const { data } = await admin.auth.getUser(auth.slice(7)).catch(() => ({ data: null as any }));
      if (data?.user) {
        const { data: m } = await admin.from('malharia_members').select('workspace,role').eq('user_id', data.user.id).maybeSingle();
        if (m?.workspace !== WORKSPACE || m?.role !== 'admin') return json({ error: 'Só o administrador da Camomila' }, 403);
        isAdmin = true;
      }
    }
    // Chamada do agendamento (sem login): faz no máximo 1 backup por dia — chamar de novo não faz nada.
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' });
    if (!isAdmin) {
      const { data: last } = await admin.from('malharia_records').select('record_value').eq('workspace', WORKSPACE).eq('record_key', 'sys-drive-last').maybeSingle();
      if (last?.record_value === today) return json({ ok: true, skipped: 'backup de hoje já feito' });
    }
    const { data: rows, error } = await admin.from('malharia_records').select('record_key,record_value').eq('workspace', WORKSPACE).like('record_key', 'cm-%');
    if (error) throw error;
    const records = Object.fromEntries((rows || []).map(r => [r.record_key, r.record_value]));
    const payload = { format: 'MALHARIA-BACKUP', formatVersion: 1, app: 'Camomila Uniformes', workspace: WORKSPACE, createdAt: new Date().toISOString(),
      createdAtLocal: new Date().toLocaleString('pt-BR', { timeZone: 'America/Fortaleza' }), recordCount: Object.keys(records).length, records,
      notice: 'Backup automático diário da Camomila. Para voltar: no app, Configurações › Dados e backup › Restaurar arquivo.' };
    const up = await upload(await googleToken(), FOLDER, `CAMOMILA-BACKUP-${stamp()}.json`, JSON.stringify(payload));
    await admin.from('malharia_records').upsert({ workspace: WORKSPACE, record_key: 'sys-drive-last', record_value: today }, { onConflict: 'workspace,record_key' });
    return json({ ok: true, file: up.name, id: up.id, records: payload.recordCount });
  } catch (e) { console.error(e); return json({ error: e instanceof Error ? e.message : 'Falha no backup' }, 500); }
});
