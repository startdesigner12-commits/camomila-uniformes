-- Camomila Uniformes — agenda o backup no Google Drive todo dia às 18:00 (horário de Fortaleza/Brasília = 21:00 UTC).
-- Antes: publicar a função backup-drive e criar os segredos (ver LEIA-ME-BACKUP-DRIVE.md).
-- 1) Project Settings > Vault > Add new secret: nome CAMOMILA_CRON_SECRET, valor = a MESMA senha usada no segredo da função.
-- 2) SQL Editor > New query > colar tudo > Run.
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;
select cron.unschedule(jobid) from cron.job where jobname = 'camomila-backup-drive';
select cron.schedule('camomila-backup-drive', '0 21 * * *', $$
  select net.http_post(
    url := 'https://bchhhcsnyldxewzxxqys.supabase.co/functions/v1/backup-drive',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'CAMOMILA_CRON_SECRET' limit 1)),
    body := '{}'::jsonb);
$$);
