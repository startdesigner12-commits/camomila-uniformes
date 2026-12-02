// Modelo do e-mail "Esqueci o PIN". Usado pela função recuperar-pin (Supabase) e pela prévia email-recuperar-pin.html.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function recoveryEmail({ app, username, fullName, link, logoUrl }) {
  const subject = `${app.name}: crie seu PIN novo`;
  const hi = fullName ? `Oi, ${esc(fullName)}!` : 'Oi!';
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${app.bg};font-family:Arial,Helvetica,sans-serif;color:#3d3833">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${app.bg};padding:28px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:22px;overflow:hidden;border:1px solid #ece3d3">
    <tr><td style="height:6px;background:${app.color};${app.bar ? `background-image:${app.bar};` : ''}font-size:0;line-height:0">&nbsp;</td></tr>
    <tr><td align="center" style="padding:28px 28px 6px"><img src="${esc(logoUrl)}" width="230" alt="${esc(app.name)}" style="display:block;width:230px;max-width:80%;height:auto;border:0"></td></tr>
    <tr><td style="padding:12px 32px 0;text-align:center">
      <h1 style="margin:0 0 10px;font-size:22px;color:#3d3833">${hi}</h1>
      <p style="margin:0 0 6px;font-size:15px;line-height:1.55;color:#5f574e">Recebemos um pedido para criar um PIN novo no app da ${esc(app.short || app.name)}.</p>
      <p style="margin:0 0 22px;font-size:15px;line-height:1.55;color:#5f574e">Seu nome de usuário é <b style="color:#3d3833">${esc(username)}</b>.</p>
    </td></tr>
    <tr><td align="center" style="padding:0 32px">
      <a href="${esc(link)}" style="display:inline-block;background:${app.color};color:${app.text};text-decoration:none;font-weight:bold;font-size:15px;letter-spacing:1px;padding:15px 30px;border-radius:14px">CRIAR MEU PIN NOVO</a>
    </td></tr>
    <tr><td style="padding:22px 32px 6px;text-align:center">
      <p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:#8c8378">O link abre o app, você confirma seu nome de usuário e escolhe o PIN novo. Ele vale por 1 hora e só pode ser usado uma vez.</p>
      <p style="margin:0;font-size:13px;line-height:1.5;color:#8c8378">Não pediu isso? Pode ignorar este e-mail: seu PIN continua o mesmo.</p>
    </td></tr>
    <tr><td style="padding:18px 32px 24px;text-align:center"><p style="margin:0;font-size:11px;color:#b0a698;word-break:break-all">Se o botão não abrir, copie este endereço no navegador:<br>${esc(link)}</p></td></tr>
  </table>
  <p style="margin:16px 0 0;font-size:11px;color:#a39a8e">${esc(app.name)} · enviado pelo app</p>
</td></tr></table></body></html>`;
  const text = `${fullName ? 'Oi, ' + fullName + '!' : 'Oi!'}\n\nRecebemos um pedido para criar um PIN novo no app da ${app.short || app.name}.\nSeu nome de usuário é: ${username}\n\nAbra este link para criar o PIN novo (vale por 1 hora):\n${link}\n\nNão pediu isso? Ignore este e-mail: seu PIN continua o mesmo.`;
  return { subject, html, text };
}
