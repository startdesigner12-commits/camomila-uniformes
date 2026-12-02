// Configuração pública do Supabase da Camomila Uniformes (projeto próprio).
// Nunca coloque service_role/secret key aqui.
// Projeto Supabase: camomila-uniformes (conta uniformescamomila@gmail.com). Com isso preenchido, os aparelhos sincronizam.
window.START_CONFIG = {
  SUPABASE_URL: 'https://bchhhcsnyldxewzxxqys.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_29VG7YKLNq0YEXLBR7pd9Q_1Lbh2tnp', // chave pública (pode ficar no app)
  APP_URL: 'https://startdesigner12-commits.github.io/camomila-uniformes/', // versão publicada: de onde vêm as atualizações automáticas
  VAPID_PUBLIC_KEY: '',      // gerada por: node scripts/gerar-chaves-push.cjs
};
