-- Camomila Uniformes — agenda o backup no Google Drive todo dia às 18:00 (Fortaleza/Brasília = 21:00 UTC).
-- Antes: publicar a função backup-drive (Verify JWT desligado) e colar as 3 chaves do Google nos segredos.
-- SQL Editor > New query > colar tudo > Run.
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;
select cron.unschedule(jobid) from cron.job where jobname = 'camomila-backup-drive';
select cron.schedule('camomila-backup-drive', '0 21 * * *', $$
  select net.http_post(url := 'https://bchhhcsnyldxewzxxqys.supabase.co/functions/v1/backup-drive',
    headers := '{"Content-Type": "application/json"}'::jsonb, body := '{}'::jsonb);
$$);
