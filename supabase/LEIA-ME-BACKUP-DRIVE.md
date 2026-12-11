# Backup diário da Camomila no Google Drive (cadubcciifma@gmail.com → pasta "Camomila")

Todo dia às 18h o Supabase da Camomila gera um arquivo `CAMOMILA-BACKUP-AAAA-MM-DD-HH-MM-SS.json` com todos os dados do app
e salva na pasta "Camomila" do Drive. Só dados da Camomila. Para voltar um backup: no app, Configurações › Dados e backup › Restaurar arquivo.

1. Drive (cadubcciifma@gmail.com): pasta **Camomila** criada em 11/12 — id 1umzyXG264huBzLPTN4SYHFiQInQROVy1 (já está no código).
2. Chaves do Google (autorizadas com cadubcciifma@gmail.com): GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_REFRESH_TOKEN.
3. Supabase da Camomila › Edge Functions › Deploy a new function › Via Editor › nome **backup-drive** › colar `functions/backup-drive/index.ts` › Deploy.
   Na função: desligar "Verify JWT with legacy secret".
4. Edge Functions › Secrets: as 3 chaves do Google + CAMOMILA_CRON_SECRET (senha longa inventada).
5. Project Settings › Vault › secret CAMOMILA_CRON_SECRET com a MESMA senha.
6. SQL Editor: rodar `backup-drive-agendamento.sql`.
7. Testar: no app (conta da Camila), Configurações › Dados e backup › "☁️ Enviar backup para o Google Drive agora".
