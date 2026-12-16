/* PDFs (orçamento e relatório) e etiqueta de lote.
   Igual à START: abre uma pré-visualização com os botões "Gerar PDF" e "Voltar".
   "Gerar PDF" abre a janela de impressão do aparelho; lá a pessoa escolhe "Salvar como PDF" (ou imprime). */
(() => {
  'use strict';
  const C = window.CamomilaCore, app = window.APP_CONFIG || {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const abs = p => new URL(p, location.href).href;
  // No app de Android (celular da loja) salvar, compartilhar e imprimir passam pela ponte do aplicativo.
  const AND = window.CamomilaAndroid || null;
  const blobB64 = blob => new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(blob); });
  const accent = () => (app.colors && (app.colors.printAccent || app.colors.accent)) || '#4e8a10';

  function baseCss(page = 'A4') {
    return `@page{size:${page};margin:${page === 'A4' ? '14mm' : '4mm'}}*{box-sizing:border-box}body{margin:0;font:12px/1.45 Arial,Helvetica,sans-serif;color:#1d1a1f;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    h1,h2,h3{margin:0}.top{display:flex;justify-content:space-between;align-items:center;gap:20px;border-bottom:3px solid ${accent()};padding-bottom:12px;margin-bottom:16px}.top img{max-height:70px;max-width:220px}
    .co{text-align:right;font-size:11px;color:#555}.co b{color:#1d1a1f;font-size:13px}.title{display:flex;justify-content:space-between;align-items:baseline;margin:6px 0 14px}.title h1{font-size:20px;color:${accent()};letter-spacing:1px}
    .box{border:1px solid #ddd;border-radius:8px;padding:10px 12px;margin-bottom:14px;display:grid;grid-template-columns:1fr 1fr;gap:4px 16px}.box span{color:#777;font-size:10px;text-transform:uppercase;letter-spacing:.5px;display:block}
    table{width:100%;border-collapse:collapse;margin-bottom:12px}th{background:${accent()};color:#fff;text-align:left;padding:7px 8px;font-size:11px}td{padding:7px 8px;border-bottom:1px solid #eee}td.n,th.n{text-align:right;white-space:nowrap}
    .tot{display:flex;justify-content:flex-end}.tot div{border:2px solid ${accent()};border-radius:8px;padding:8px 14px;font-size:15px}.tot b{color:${accent()};font-size:18px;margin-left:10px}
    .obs{margin-top:16px;padding:10px 12px;background:#f6f3f7;border-radius:8px;white-space:pre-wrap}.foot{margin-top:24px;text-align:center;color:#888;font-size:10px}
    .bars{display:grid;gap:5px}.bar{display:grid;grid-template-columns:140px 1fr 90px;gap:8px;align-items:center}.track{height:9px;background:#eee;border-radius:5px;overflow:hidden}.fill{height:100%;background:${accent()}}.sec{margin-top:16px}@media screen{body{padding:18px}}.sec h2{font-size:13px;margin-bottom:8px;color:${accent()}}
    .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.cards div{border:1px solid #ddd;border-radius:8px;padding:8px}.cards span{display:block;color:#777;font-size:10px}.cards b{font-size:15px}`;
  }
  function company(ctx) { const c = ctx.company || {}; return `<div class="co"><b>${esc(c.name || app.name)}</b>${c.phone ? '<br>WhatsApp ' + esc(c.phone) : ''}${c.instagram ? '<br>' + esc(c.instagram) : ''}${c.address ? '<br>' + esc(c.address) : ''}${c.doc ? '<br>' + esc(c.doc) : ''}</div>`; }
  function head(ctx) { return `<div class="top"><img src="${esc(abs(app.logoPrint || app.logo))}" alt="">${company(ctx)}</div>`; }
  function doc(title, css, body) { return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${body}</body></html>`; }

  function preview(title, html, extra, opts = {}) {
    const host = document.createElement('div'); host.className = 'preview';
    const pdfBtns = opts.pages ? '<button type="button" data-a="pdf">🖨 Imprimir PDF</button><button type="button" class="primary" data-a="save">💾 Salvar PDF</button>' : '<button type="button" class="primary" data-a="pdf">Gerar PDF</button>';
    host.innerHTML = `<header><b>${esc(title)}</b><span class="actions"><button type="button" data-a="back">Voltar</button>${(extra || []).map((x, i) => `<button type="button" data-extra="${i}">${esc(x.label)}</button>`).join('')}${pdfBtns}</span></header><iframe title="Pré-visualização"></iframe>`;
    document.body.append(host);
    const frame = host.querySelector('iframe'); frame.srcdoc = html;
    const close = () => { host.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    host.querySelector('[data-a=back]').onclick = close;
    host.querySelectorAll('[data-extra]').forEach(b => { b.onclick = () => { close(); extra[Number(b.dataset.extra)].onClick(); }; });
    host.querySelector('[data-a=pdf]').onclick = () => {
      const w = frame.contentWindow; const old = document.title; document.title = title;
      if (AND) { AND.printHtml(html, title); return; }
      try { w.focus(); w.print(); } catch (_) { const url = URL.createObjectURL(new Blob([html], { type: 'text/html' })); window.open(url, '_blank'); }
      setTimeout(() => { document.title = old; }, 1500);
    };
    const saveBtn = host.querySelector('[data-a=save]');
    if (saveBtn) saveBtn.onclick = async () => {
      const label = saveBtn.textContent; saveBtn.disabled = true; saveBtn.textContent = 'Gerando PDF…';
      try { await savePdf(frame.contentDocument, opts.pages, (opts.fileName || title) + '.pdf'); }
      catch (e) { if (e && e.name !== 'AbortError') { console.error(e); alertToast('Não consegui gerar o PDF. Use "Imprimir PDF" e escolha "Salvar como PDF".'); } }
      finally { saveBtn.disabled = false; saveBtn.textContent = label; }
    };
  }
  function alertToast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 5000); }

  // ---------- Salvar PDF de verdade (escolhendo a pasta) ----------
  // Cada página A4 vira uma imagem nítida (desenhada a partir do próprio HTML) e entra num PDF montado aqui mesmo.
  const toDataURL = async src => {
    if (!src || src.startsWith('data:')) return src;
    try { const b = await (await fetch(src)).blob(); return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); } catch (_) { return src; }
  };
  async function pageToJpeg(page, css, scale) {
    const W = 794, H = 1123; // A4 a 96 dpi
    const clone = page.cloneNode(true);
    for (const img of clone.querySelectorAll('img')) img.setAttribute('src', await toDataURL(img.getAttribute('src')));
    const xhtml = new XMLSerializer().serializeToString(clone);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="${W}" height="${H}"><div xmlns="http://www.w3.org/1999/xhtml" class="fo-root" style="width:${W}px;height:${H}px;background:#fff"><style>${css.replace(/(^|\})\s*body\s*\{/g, '$1 body,.fo-root{').replace(/@media screen\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, '')} .pg{box-shadow:none!important;margin:0!important}</style>${xhtml}</div></foreignObject></svg>`;
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
  }
  function buildPdf(imgs) {
    const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
    const add = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, body) => { offs[n] = len; add(`${n} 0 obj\n`); body(); add('\nendobj\n'); };
    add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const n = imgs.length, kids = imgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => add(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
    imgs.forEach((im, i) => {
      const p = 3 + i * 3, PW = 595.28, PH = 841.89, content = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
      obj(p, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${p + 1} 0 R >> >> /Contents ${p + 2} 0 R >>`));
      obj(p + 1, () => { add(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`); add(im.bytes); add('\nendstream'); });
      obj(p + 2, () => add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    });
    const total = 3 + n * 3, xref = len;
    add(`xref\n0 ${total}\n0000000000 65535 f \n` + offs.slice(1, total).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
    add(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  async function savePdf(doc, selector, fileName) {
    fileName = fileName.replace(/[\\/:*?"<>|]+/g, '-');
    let handle = null;
    if (window.showSaveFilePicker && !AND) { // abre a janela "Salvar como" do Windows: escolhe Área de Trabalho, Downloads…
      handle = await window.showSaveFilePicker({ suggestedName: fileName, startIn: 'desktop', types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] });
    }
    const css = [...doc.querySelectorAll('style')].map(s => s.textContent).join('\n');
    const pages = [...doc.querySelectorAll(selector)], imgs = [];
    for (const pg of pages) imgs.push(await pageToJpeg(pg, css, 2.5));
    const blob = buildPdf(imgs);
    if (handle) { const w = await handle.createWritable(); await w.write(blob); await w.close(); alertToast('✓ PDF salvo.'); return; }
    if (AND) { AND.saveFile(fileName, 'application/pdf', await blobB64(blob), true); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fileName; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // ---------- Orçamento detalhado (no estilo da START, em fundo branco com amarelo, cinza e verde) ----------
  // Contato da empresa: o que estiver em Configurações › Empresa, senão o padrão da Camomila.
  const withCo = c => { const d = app.company || {}; c = c || {}; return { ...d, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v)) }; };
  const Q = { y: '#f5c518', yd: '#c99a00', g: '#4e8a10', gl: '#eef5e4', k: '#3d3833', m: '#8a8178', l: '#e8e0d0', c: '#fbf7ec' };
  const ICON = {
    ig: `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="${Q.yd}" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="${Q.yd}"/></svg>`,
    wa: `<svg viewBox="0 0 24 24" width="12" height="12" fill="${Q.g}"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>`,
  };
  function quoteCss() {
    return `@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0}body{font:11px/1.45 Montserrat,Arial,Helvetica,sans-serif;color:${Q.k};-webkit-print-color-adjust:exact;print-color-adjust:exact}
    @media screen{body{background:#e9e4da;padding:18px 0}.page{margin:0 auto 18px;box-shadow:0 6px 28px rgba(60,45,20,.18)}}
    .page{width:210mm;height:296.6mm;background:#fff;position:relative;overflow:hidden;padding:15mm 16mm 11mm;display:flex;flex-direction:column;page-break-after:always;break-after:page}
    .page:last-child{page-break-after:auto;break-after:auto}.page.auto{height:auto;min-height:296.6mm;overflow:visible}
    .band{position:absolute;left:0;right:0;top:0;height:7px;background:linear-gradient(90deg,${Q.y} 0 62%,${Q.g} 62% 100%)}
    .petal{position:absolute;width:220px;height:220px;border-radius:50%;opacity:.38;background:radial-gradient(circle closest-side,${Q.y} 0 15%,transparent 16%),repeating-conic-gradient(from 3deg,#f4efe3 0 10deg,transparent 10deg 18deg);-webkit-mask:radial-gradient(circle closest-side,#000 96%,transparent 100%);mask:radial-gradient(circle closest-side,#000 96%,transparent 100%)}
    .k{font-size:9.5px;font-weight:800;letter-spacing:3px;text-transform:uppercase;color:${Q.g}}.code{font-size:9.5px;font-weight:800;letter-spacing:2.5px;color:${Q.yd}}
    .ph{display:flex;justify-content:space-between;align-items:center;padding-bottom:9px;border-bottom:1px solid ${Q.l}}
    .cv{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;position:relative;z-index:1}
    .cv img{width:76mm;max-height:42mm;object-fit:contain}.dash{width:26mm;height:3px;border-radius:2px;background:${Q.y};margin:9mm 0 7mm}
    .cv h1{font-size:30px;line-height:1.1;font-weight:900;letter-spacing:1px;text-transform:uppercase;margin:0;color:${Q.k}}
    .prods{margin-top:6px;font-size:10px;letter-spacing:2.5px;text-transform:uppercase;color:${Q.m}}
    .for{margin-top:11mm}.for span{display:block;font-size:8.5px;font-weight:800;letter-spacing:3.5px;color:${Q.m}}.for b{display:block;font-size:19px;margin-top:5px}.for small{color:${Q.m};font-size:11px}
    .cvtot{margin-top:10mm;display:inline-grid;gap:3px;padding:13px 30px 14px;border-radius:16px;background:${Q.g};color:#fff;box-shadow:0 8px 22px rgba(78,138,16,.22)}
    .cvtot span{font-size:8.5px;font-weight:800;letter-spacing:3px;color:${Q.y}}.cvtot b{font-size:30px;font-weight:900;letter-spacing:.5px;line-height:1.1}.cvtot small{font-size:10px;opacity:.85}
    .dates{display:grid;grid-template-columns:1fr 1px 1fr;align-items:center;border-top:1px solid ${Q.l};border-bottom:1px solid ${Q.l};padding:10px 0;margin-bottom:9px;text-align:center}
    .dates i{height:34px;background:${Q.l}}.dates span{display:block;font-size:8px;font-weight:800;letter-spacing:2.5px;color:${Q.m}}.dates b{font-size:16px;font-weight:800}
    .social{display:flex;justify-content:center;align-items:center;gap:14px;font-size:10px;color:${Q.k};margin-top:auto;padding-top:8px}.social span{display:inline-flex;align-items:center;gap:6px}.social em{width:2px;height:13px;background:${Q.y}}
    .ih{display:flex;align-items:center;gap:12px;padding-bottom:9px;border-bottom:1px solid ${Q.l};margin-bottom:6mm}.ih img{height:11mm;max-width:30mm;object-fit:contain}.ih .pg{margin-left:auto;font-size:10px;font-weight:800;letter-spacing:2px;color:${Q.yd}}
    .item{margin-bottom:7mm;break-inside:avoid}
    .it-t{display:flex;align-items:center;gap:10px;margin-bottom:4mm}.ico{width:24px;height:24px;border-radius:7px;border:2px solid ${Q.y};display:grid;place-items:center;color:${Q.yd};font-weight:900;font-size:15px;line-height:1}
    .it-t h2{font-size:21px;font-weight:900;letter-spacing:.5px;text-transform:uppercase;margin:0}.it-t .n{margin-left:auto;font-size:9px;font-weight:800;letter-spacing:2px;color:${Q.m}}
    .it-b{display:grid;grid-template-columns:68mm 1fr;gap:7mm;align-items:stretch}.it-b.noimg{grid-template-columns:1fr}
    .it-img{height:76mm;border:1px solid ${Q.l};border-radius:14px;background:#fff;display:grid;place-items:center;overflow:hidden;padding:4mm}.it-img img{max-width:100%;max-height:100%;object-fit:contain}
    .it-i{display:flex;flex-direction:column;gap:4mm}
    .chips{display:flex;flex-wrap:wrap;gap:6px}.chip{border:1px solid ${Q.l};background:${Q.c};border-radius:999px;padding:5px 11px;font-size:10px}.chip span{color:${Q.m};font-weight:700;letter-spacing:1px;text-transform:uppercase;font-size:8px;margin-right:5px}
    .desc{margin:0;font-size:11.5px;line-height:1.55;color:#5f574e}
    .price{margin-top:auto;display:grid;grid-template-columns:1fr 1.25fr;gap:3mm}
    .pc{border-radius:13px;padding:10px 13px;background:${Q.c};border:1px solid ${Q.l}}.pc span{display:block;font-size:8px;font-weight:800;letter-spacing:2px;color:${Q.m};text-transform:uppercase}.pc b{display:block;font-size:22px;font-weight:900;margin-top:3px;line-height:1.1}
    .pc.unit{background:#fff8d9;border-color:#f3dc84}.pc.unit b{color:#7a5d00}
    .pc.sub{grid-column:1/-1;background:${Q.g};border-color:${Q.g};color:#fff;display:flex;justify-content:space-between;align-items:center;padding:13px 16px}.pc.sub span{color:${Q.y};font-size:9px}.pc.sub b{font-size:28px;margin:0}
    .sec{display:flex;align-items:center;gap:10px;margin:0 0 5mm}.sec h2{font-size:19px;font-weight:900;letter-spacing:.5px;text-transform:uppercase;margin:0}
    table{width:100%;border-collapse:separate;border-spacing:0;margin-bottom:5mm;font-size:11px}th{background:${Q.k};color:#fff;text-align:left;padding:8px 10px;font-size:8.5px;letter-spacing:1.5px;text-transform:uppercase;font-weight:800}
    th:first-child{border-radius:9px 0 0 9px}th:last-child{border-radius:0 9px 9px 0}td{padding:9px 10px;border-bottom:1px solid ${Q.l};vertical-align:top}td small{display:block;color:${Q.m};font-size:9.5px;margin-top:2px}
    .n{text-align:right;white-space:nowrap}td.n b{font-size:12px}tr td:first-child{color:${Q.m};font-weight:800;width:28px}
    .grand{display:flex;justify-content:space-between;align-items:center;border-radius:16px;background:${Q.g};color:#fff;padding:15px 20px;margin-bottom:6mm;box-shadow:0 8px 22px rgba(78,138,16,.2)}
    .grand span{display:block;font-size:9.5px;font-weight:800;letter-spacing:3px;color:${Q.y}}.grand small{opacity:.85;font-size:10.5px}.grand b{font-size:34px;font-weight:900;line-height:1}
    .conds{display:grid;grid-template-columns:repeat(3,1fr);gap:3mm;margin-bottom:5mm}.cd{border:1px solid ${Q.l};border-left:4px solid ${Q.y};border-radius:12px;padding:10px 12px;background:${Q.c}}
    .cd span{display:block;font-size:8px;font-weight:800;letter-spacing:2px;color:${Q.m};text-transform:uppercase}.cd b{display:block;font-size:12.5px;margin-top:3px}
    .obs{border:1px dashed ${Q.l};border-radius:12px;padding:11px 13px;white-space:pre-wrap;font-size:11px;color:#5f574e;margin-bottom:5mm}.obs b{color:${Q.k};display:block;margin-bottom:3px;font-size:9px;letter-spacing:2px;text-transform:uppercase}
    .sign{display:grid;grid-template-columns:2fr 1fr;gap:10mm;margin-top:9mm}.sign div{border-top:1.5px solid ${Q.k};padding-top:5px;font-size:9px;color:${Q.m};letter-spacing:1px;text-transform:uppercase}`;
  }
  function quote(q, ctx) {
    const client = ctx.client || {}, co = withCo(ctx.company), items = q.items || [], total = C.itemsTotal(items);
    const valid = q.date ? C.shift(q.date, Number(q.validDays) || 15) : '';
    const num = String(q.number || 0).padStart(4, '0'), code = `ORC-${String(app.shortName || app.name || 'CAM').slice(0, 3).toUpperCase()}-${num}`;
    const logo = esc(abs(app.logoPrint || app.logo)), pieces = C.piecesOf(items);
    const prods = [...new Set(items.map(i => i.product).filter(Boolean))].join(' · ');
    const social = `<div class="social">${co.instagram ? `<span>${ICON.ig}${esc(co.instagram)}</span>` : ''}${co.instagram && co.phone ? '<em></em>' : ''}${co.phone ? `<span>${ICON.wa}${esc(co.phone)}</span>` : ''}${!co.instagram && !co.phone ? `<span>${esc(co.name || app.name)}</span>` : ''}</div>`;
    // Cada página cabe 2 itens com imagem, ou 1 com imagem + 2 sem, ou 4 sem imagem.
    const pairs = []; let cur = [], room = 0;
    items.forEach((it, i) => { const cost = it.img ? 2 : 1; if (cur.length && room + cost > 4) { pairs.push(cur); cur = []; room = 0; } cur.push({ it, i }); room += cost; });
    if (cur.length) pairs.push(cur);
    const totalPages = pairs.length + 1, pg = n => `${String(n).padStart(2, '0')} / ${String(totalPages).padStart(2, '0')}`;
    const ih = n => `<div class="band"></div><div class="ih"><img src="${logo}" alt=""><span class="k">Orçamento</span><span class="pg">${pg(n)}</span></div>`;
    const cover = `<div class="page"><div class="band"></div><div class="petal" style="left:-110px;bottom:120px"></div><div class="petal" style="right:-120px;top:150px;width:260px;height:260px"></div>
      <div class="ph"><span class="k">Orçamento</span><span class="code">${code}</span></div>
      <div class="cv"><img src="${logo}" alt="${esc(co.name || app.name)}"><div class="dash"></div><h1>${esc(q.title || 'Orçamento')}</h1>${prods ? `<div class="prods">${esc(prods)}</div>` : ''}
        <div class="for"><span>PREPARADO PARA</span><b>${esc(client.name || 'Cliente')}</b>${client.phone ? `<small>${esc(client.phone)}</small>` : ''}</div>
        <div class="cvtot"><span>INVESTIMENTO TOTAL</span><b>${C.brl(total)}</b><small>${pieces} peças · ${items.length} ${items.length === 1 ? 'item' : 'itens'}</small></div></div>
      <div class="dates"><div><span>DATA</span><b>${C.br(q.date)}</b></div><i></i><div><span>VÁLIDO ATÉ</span><b>${C.br(valid)}</b></div></div>${social}</div>`;
    const itemHtml = (it, idx) => {
      const qty = C.qtyOf(it.qty), unit = Number(it.unit) || 0;
      const chips = [['Tamanho', it.size], ['Cor', it.color]].filter(x => x[1]).map(([l, v]) => `<span class="chip"><span>${l}</span>${esc(v)}</span>`).join('');
      return `<section class="item"><div class="it-t"><span class="ico">+</span><h2>${esc(it.product)}</h2><span class="n">ITEM ${String(idx + 1).padStart(2, '0')}</span></div>
        <div class="it-b ${it.img ? '' : 'noimg'}">${it.img ? `<div class="it-img"><img src="${esc(it.img)}" alt=""></div>` : ''}
        <div class="it-i">${chips ? `<div class="chips">${chips}</div>` : ''}${it.desc ? `<p class="desc">${esc(it.desc)}</p>` : ''}
          <div class="price"><div class="pc"><span>Quantidade</span><b>${qty}</b></div><div class="pc unit"><span>Valor unitário</span><b>${C.brl(unit)}</b></div><div class="pc sub"><span>SUBTOTAL</span><b>${C.brl(qty * unit)}</b></div></div></div></div></section>`;
    };
    const itemPages = pairs.map((pr, p) => `<div class="page">${ih(p + 1)}${pr.map(x => itemHtml(x.it, x.i)).join('')}${social}</div>`).join('');
    const rows = items.map((it, i) => `<tr><td>${String(i + 1).padStart(2, '0')}</td><td><b>${esc(it.product)}</b>${[it.size, it.color].filter(Boolean).length ? `<small>${esc([it.size, it.color].filter(Boolean).join(' · '))}</small>` : ''}${it.desc ? `<small>${esc(it.desc)}</small>` : ''}</td><td class="n">${C.qtyOf(it.qty)}</td><td class="n">${C.brl(it.unit)}</td><td class="n"><b>${C.brl(C.qtyOf(it.qty) * (Number(it.unit) || 0))}</b></td></tr>`).join('');
    const summary = `<div class="page auto">${ih(totalPages)}<div class="sec"><span class="ico">✓</span><h2>Resumo do orçamento</h2></div>
      <table><thead><tr><th>#</th><th>Produto</th><th class="n">Qtd.</th><th class="n">Valor unit.</th><th class="n">Subtotal</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="grand"><div><span>TOTAL DO ORÇAMENTO</span><small>${pieces} peças · ${code}</small></div><b>${C.brl(total)}</b></div>
      <div class="conds"><div class="cd"><span>Prazo de entrega</span><b>${esc(q.deadline || 'A combinar')}</b></div><div class="cd"><span>Forma de pagamento</span><b>${esc(q.payment || 'A combinar')}</b></div><div class="cd"><span>Válido até</span><b>${C.br(valid)}</b></div></div>
      ${q.notes ? `<div class="obs"><b>Observações</b>${esc(q.notes)}</div>` : ''}
      <div class="sign"><div>Aprovação do cliente</div><div>Data</div></div>${social}</div>`;
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Orçamento ${code}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;700;800;900&display=swap"><style>${quoteCss()}</style></head><body>${cover}${itemPages}${summary}</body></html>`;
    preview(`Orcamento ${code} - ${client.name || 'cliente'}`, html);
  }

  // ---------- Orçamento em IMAGEM (para mandar no WhatsApp) ----------
  // Uma imagem compacta, como a planilha da Camomila, só que bonita: marca no topo, nº e datas, cliente e contato,
  // foto da arte (se tiver), tabela QTDE · MODELO · COR · TAMANHO · VALOR · TOTAL, total, prazo e pagamento.
  const loadImg = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  const FONT = (w, px) => `${w} ${px}px "Segoe UI", Inter, Arial, sans-serif`;
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function wrap(g, text, maxW, maxLines = 3) {
    const words = String(text || '').split(/\s+/).filter(Boolean), lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; } }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines.length = maxLines; let l = lines[maxLines - 1]; while (l && g.measureText(l + '…').width > maxW) l = l.slice(0, -1); lines[maxLines - 1] = l + '…'; }
    return lines.length ? lines : [''];
  }
  function fit(g, text, maxW) { let t = String(text || ''); if (g.measureText(t).width <= maxW) return t; while (t && g.measureText(t + '…').width > maxW) t = t.slice(0, -1); return t + '…'; }

  async function drawQuote(q, ctx) {
    // Estilo da planilha da Camomila (verde, linhas marcadas), mais caprichado.
    const client = ctx.client || {}, co = withCo(ctx.company), s = ctx.settings || {}, items = q.items || [];
    const total = C.itemsTotal(items), pieces = C.piecesOf(items), num = String(q.number || 0);
    const valid = q.date ? C.shift(q.date, Number(q.validDays) || Number(s.quoteValidity) || 15) : '';
    const deadline = q.deadline || s.quoteDeadline || `${s.dueDays || 7} dias úteis após a aprovação da arte`;
    const payment = q.payment || s.quotePayment || '50% de entrada e 50% na entrega';
    const logo = await loadImg(abs(app.logoPrint || app.logo));
    const artSrc = (Array.isArray(q.imgs) && q.imgs.length ? q.imgs : [q.img || ((items.find(i => i.img) || {}).img) || '']).filter(Boolean).slice(0, 3);
    const arts = (await Promise.all(artSrc.map(loadImg))).filter(Boolean), art = arts[0];
    const G = { bg: '#e8f3dd', bg2: '#f4f9ee', line: '#b9d39f', dark: '#4e8a10', ink: '#3d3833', muted: '#6f7a63' };
    const W = 1080, P = 28, IW = W - P * 2, S = 2;
    const cols = [{ t: 'QTDE', w: 84, a: 'center' }, { t: 'MODELO', w: 0, a: 'center' }, { t: 'COR', w: 128, a: 'center' }, { t: 'TAMANHO', w: 118, a: 'center' }, { t: 'R$', w: 132, a: 'right' }, { t: 'TOTAL', w: 150, a: 'right' }];
    cols[1].w = IW - cols.reduce((a, c) => a + c.w, 0);
    const paint = (g, draw) => {
      const fill = (x, y, w, h, c) => { if (draw) { g.fillStyle = c; g.fillRect(x, y, w, h); } };
      const line = (x1, y1, x2, y2, c = G.line, w = 2) => { if (draw) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); } };
      const text = (t, x, y, f, color, align = 'left') => { if (!draw) return; g.font = f; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); };
      if (draw) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, 99999); }
      let y = P;
      const top = y;
      // ---- Cabeçalho: marca (e foto pequena ao lado) | Criado em / Válido até / Orçamento nº
      const HH = 232, RC = 270, LW = IW - RC;
      fill(P, y, IW, HH, G.bg);
      const boxW = arts.length > 1 ? 140 : 190, artW = arts.length ? arts.length * boxW + (arts.length - 1) * 10 : 0;
      if (logo && draw) { const aw = LW - artW - 40, r = Math.min((aw - 20) / logo.width, (HH - 40) / logo.height); g.drawImage(logo, P + (aw - logo.width * r) / 2 + 10, y + (HH - logo.height * r) / 2, logo.width * r, logo.height * r); }
      arts.forEach((im, k) => { const bx = P + LW - artW - 18 + k * (boxW + 10), by = y + 15, bw = boxW, bh = HH - 30; if (draw) { rr(g, bx, by, bw, bh, 12); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = G.line; g.lineWidth = 2; g.stroke(); const r = Math.min((bw - 14) / im.width, (bh - 14) / im.height); g.drawImage(im, bx + (bw - im.width * r) / 2, by + (bh - im.height * r) / 2, im.width * r, im.height * r); } });
      const rx = P + LW; line(rx, y, rx, y + HH, G.dark, 3);
      const c1 = 80, c2 = 50, c3 = HH - c1 - c2;
      text('Criado em:', rx + RC / 2, y + 32, FONT(600, 19), G.muted, 'center'); text(C.br(q.date), rx + RC / 2, y + 66, FONT(800, 26), G.ink, 'center');
      line(rx, y + c1, rx + RC, y + c1, G.dark, 3);
      text(`Válido até ${C.br(valid)}`, rx + RC / 2, y + c1 + 36, FONT(600, 18), G.muted, 'center');
      line(rx, y + c1 + c2, rx + RC, y + c1 + c2, G.dark, 3);
      text('Orçamento nº', rx + RC / 2, y + c1 + c2 + 30, FONT(600, 19), G.muted, 'center'); text(num, rx + RC / 2, y + c1 + c2 + 84, FONT(900, 44), G.dark, 'center');
      y += HH; line(P, y, P + IW, y, G.dark, 3);
      // ---- Cliente / Contato (e título, se tiver)
      const infoRow = (label, value) => { const h = 50; fill(P, y, IW, h, G.bg); text(label, P + 16, y + 33, FONT(600, 20), G.muted); g.font = FONT(800, 22); text(fit(g, value, IW - 140), P + 120, y + 33, FONT(800, 22), G.ink); y += h; line(P, y, P + IW, y); };
      infoRow('Cliente:', client.name || '—');
      infoRow('Contato:', q.contact || '—');
      if (q.title && q.title !== 'Orçamento') infoRow('Pedido:', q.title);
      // ---- Tabela
      const hh = 48; fill(P, y, IW, hh, G.dark);
      let x = P; cols.forEach((c, i) => { const tx = c.a === 'right' ? x + c.w - 14 : x + c.w / 2; text(c.t, c.a === 'right' ? x + c.w / 2 : tx, y + 32, FONT(800, 17), '#ffffff', 'center'); x += c.w; });
      y += hh;
      const gridTop = y;
      items.forEach((it, i) => {
        const qty = C.qtyOf(it.qty), unit = Number(it.unit) || 0;
        g.font = FONT(600, 20); const ml = wrap(g, [it.product, it.desc].filter(Boolean).join(' '), cols[1].w - 20, 2);
        const h = ml.length > 1 ? 74 : 50;
        fill(P, y, IW, h, i % 2 ? '#ffffff' : G.bg2);
        const mid = y + h / 2 + 8; let cx = P;
        const cell = (c, v, f, color = G.ink) => { const tx = c.a === 'right' ? cx + c.w - 14 : cx + c.w / 2; g.font = f; text(fit(g, v, c.w - 20), tx, mid, f, color, c.a === 'right' ? 'right' : 'center'); cx += c.w; };
        cell(cols[0], String(qty), FONT(800, 22));
        ml.forEach((l, k) => text(l, cx + cols[1].w / 2, y + (h - ml.length * 26) / 2 + 20 + k * 26, FONT(600, 20), G.ink, 'center')); cx += cols[1].w;
        cell(cols[2], it.color || '', FONT(600, 21));
        cell(cols[3], it.size || '', FONT(800, 21));
        cell(cols[4], C.brl(unit), FONT(600, 21));
        cell(cols[5], C.brl(qty * unit), FONT(800, 21));
        y += h; line(P, y, P + IW, y);
      });
      // linhas verticais da grade
      x = P; cols.slice(0, -1).forEach(c => { x += c.w; line(x, gridTop - hh, x, y); });
      // ---- Linha do total
      const th = 64;
      fill(P, y, cols[0].w, th, G.bg);
      text(String(pieces), P + cols[0].w / 2, y + 42, FONT(900, 26), G.ink, 'center');
      // valor total ocupa as colunas R$ + TOTAL (destaque amarelo); "Total:" fica logo antes
      const totW = cols[4].w + cols[5].w, totX = P + IW - totW;
      text('Total:', totX - 16, y + 41, FONT(700, 22), G.ink, 'right');
      if (draw) { g.fillStyle = Q.y; g.fillRect(totX, y, totW, th); }
      text(C.brl(total), totX + totW - 14, y + 44, FONT(900, 30), '#2a2420', 'right');
      line(P + cols[0].w, y, P + cols[0].w, y + th); line(totX, y, totX, y + th);
      y += th;
      // moldura
      if (draw) { g.strokeStyle = G.dark; g.lineWidth = 3; rr(g, P, top, IW, y - top, 6); g.stroke(); }
      // ---- Condições (pequeno, embaixo) + contato
      y += 26;
      g.font = FONT(600, 18);
      const cond = `Prazo de entrega: ${deadline}   •   Pagamento: ${payment}`;
      wrap(g, cond, IW - 10, 2).forEach((l, k) => text(l, P + 4, y + 18 + k * 26, FONT(600, 18), G.muted));
      y += (g.measureText(cond).width > IW - 10 ? 2 : 1) * 26 + 10;
      if (q.notes) { g.font = FONT(500, 18); wrap(g, 'Obs.: ' + q.notes, IW - 10, 3).forEach((l, k) => text(l, P + 4, y + 18 + k * 26, FONT(500, 18), G.muted)); y += wrap(g, 'Obs.: ' + q.notes, IW - 10, 3).length * 26 + 10; }
      const foot = [co.instagram, co.phone].filter(Boolean).join('   |   ');
      if (foot) { text(foot, W - P - 4, y + 18, FONT(700, 18), G.dark, 'right'); y += 30; }
      return y + 18;
    };
    const tmp = document.createElement('canvas').getContext('2d');
    const H = Math.ceil(paint(tmp, false));
    const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S;
    const g = cv.getContext('2d'); g.scale(S, S); paint(g, true);
    return cv;
  }

  async function quoteCard(q, ctx) {
    const client = ctx.client || {}, num = String(q.number || 0).padStart(3, '0');
    const name = `Orcamento ${num} - ${(client.name || 'cliente').replace(/[\\/:*?"<>|]/g, '')}`;
    const host = document.createElement('div'); host.className = 'preview qcard';
    host.innerHTML = `<header><b>Orçamento ${num} · ${esc(client.name || '')}</b><span class="actions"><button type="button" data-a="back">Voltar</button><button type="button" data-a="copy">${AND ? '📤 Enviar (WhatsApp)' : '📋 Copiar imagem'}</button><button type="button" data-a="png">⬇ Salvar imagem</button><button type="button" data-a="pdf">📄 Salvar como PDF</button><button type="button" class="primary" data-a="print">🖨 Imprimir</button></span></header><div class="qcard-body"><div class="muted">Montando…</div></div>`;
    document.body.append(host);
    const close = () => { host.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    host.querySelector('[data-a=back]').onclick = close;
    const cv = await drawQuote(q, ctx);
    const url = cv.toDataURL('image/png');
    host.querySelector('.qcard-body').innerHTML = `<img src="${url}" alt="Orçamento ${num}"><p class="qcard-tip">Dica: toque em <b>Copiar imagem</b> e cole direto na conversa do WhatsApp (Ctrl+V).</p>`;
    const toastMsg = t => { const el = document.createElement('div'); el.className = 'toast'; el.textContent = t; document.body.append(el); setTimeout(() => el.remove(), 3200); };
    const blob = () => new Promise(r => cv.toBlob(r, 'image/png'));
    host.querySelector('[data-a=copy]').onclick = async () => {
      if (AND) { AND.shareFile(name + '.png', 'image/png', await blobB64(await blob())); return; }
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]); toastMsg('Imagem copiada! Agora é só colar no WhatsApp (Ctrl+V).'); }
      catch (_) { toastMsg('Não deu para copiar aqui. Use “Salvar imagem”.'); }
    };
    host.querySelector('[data-a=png]').onclick = async () => {
      if (AND) { AND.saveFile(name + '.png', 'image/png', await blobB64(await blob()), false); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(await blob()); a.download = name + '.png'; document.body.append(a); a.click(); a.remove();
      toastMsg('Imagem salva na pasta Downloads.');
    };
    const printIt = hint => {
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(name)}</title><style>@page{size:A4;margin:10mm}html,body{margin:0}img{width:100%;display:block}</style></head><body><img src="${url}"></body></html>`;
      const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.append(f);
      if (AND) { AND.printHtml(html, name); return; }
      f.srcdoc = html; f.onload = () => { const old = document.title; document.title = name; try { f.contentWindow.focus(); f.contentWindow.print(); } catch (_) {} setTimeout(() => { document.title = old; f.remove(); }, 2000); };
      if (hint) toastMsg('Na janela que abrir, escolha “Salvar como PDF” em Destino.');
    };
    host.querySelector('[data-a=pdf]').onclick = () => printIt(true);
    host.querySelector('[data-a=print]').onclick = () => printIt(false);
  }

  // ---------- Ordem de serviço (ficha do cliente e da produção) ----------
  function osCss() {
    return `@page{size:A4;margin:11mm 12mm}*{box-sizing:border-box}html,body{margin:0}body{font:11px/1.45 Montserrat,Arial,Helvetica,sans-serif;color:${Q.k};-webkit-print-color-adjust:exact;print-color-adjust:exact}
    @media screen{body{background:#e9e4da;padding:18px 0}.sheet{width:210mm;min-height:296mm;margin:0 auto;background:#fff;padding:12mm 13mm;box-shadow:0 6px 28px rgba(60,45,20,.18)}}
    .sheet{position:relative}.band{height:7px;border-radius:4px;background:linear-gradient(90deg,${Q.y} 0 62%,${Q.g} 62% 100%);margin-bottom:7mm}
    .hd{display:grid;grid-template-columns:1fr auto;gap:8mm;align-items:center;padding-bottom:6mm;border-bottom:1px solid ${Q.l}}
    .hd img{width:62mm;max-height:28mm;object-fit:contain}
    .box{border:1.5px solid ${Q.l};border-radius:16px;padding:10px 14px;min-width:68mm;background:${Q.c}}
    .box .k{display:block;font-size:9px;font-weight:800;letter-spacing:3px;color:${Q.g};text-transform:uppercase}.box .num{font-size:30px;font-weight:900;line-height:1.05;margin:2px 0 6px;color:${Q.k}}.box .num small{font-size:13px;color:${Q.yd};font-weight:800;margin-right:4px}
    .meta{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px}.meta span{display:block;font-size:8px;font-weight:800;letter-spacing:1.5px;color:${Q.m};text-transform:uppercase}.meta b{font-size:12px}
    .st{display:inline-block;margin-top:6px;padding:3px 10px;border-radius:999px;background:${Q.y};color:#2a2420;font-size:9px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase}
    .cli{display:grid;grid-template-columns:1.6fr 1fr 1fr;gap:4mm;margin:6mm 0}.cli div{border-left:4px solid ${Q.y};background:${Q.c};border-radius:10px;padding:8px 12px}
    .cli span{display:block;font-size:8px;font-weight:800;letter-spacing:2px;color:${Q.m};text-transform:uppercase}.cli b{font-size:15px}
    .pc{border:1.5px solid ${Q.l};border-radius:16px;overflow:hidden;margin-bottom:5mm;break-inside:avoid;page-break-inside:avoid}
    .pc-h{display:flex;align-items:center;gap:10px;padding:8px 14px;background:${Q.k};color:#fff}.pc-h .tag{font-size:9px;font-weight:800;letter-spacing:2px;color:${Q.y}}.pc-h h2{margin:0;font-size:15px;font-weight:900;text-transform:uppercase;letter-spacing:.5px}
    .pc-h .q{margin-left:auto;font-size:11px}.pc-h .q b{font-size:18px;color:${Q.y};margin-right:3px}
    .pc-b{display:grid;grid-template-columns:1fr 52mm;gap:5mm;padding:4mm}.pc-b.noimg{grid-template-columns:1fr}
    table{width:100%;border-collapse:collapse;font-size:11.5px}th{font-size:8.5px;letter-spacing:1.5px;text-transform:uppercase;color:${Q.g};text-align:left;padding:6px 8px;border-bottom:2px solid ${Q.g};font-weight:800}
    td{padding:6px 8px;border-bottom:1px solid ${Q.l}}td.qt{font-size:15px;font-weight:900;text-align:center;width:16mm}th.qt{text-align:center}td.tm{text-align:center;width:18mm}th.tm{text-align:center}
    td.tm b{display:inline-block;min-width:30px;padding:2px 8px;border-radius:8px;background:${Q.y};color:#2a2420;font-weight:900}
    .det{margin-top:3mm;font-size:11px;color:#5f574e}.det b{color:${Q.k}}.val{margin-top:2mm;font-size:11px}.val b{color:${Q.g};font-size:13px}
    .art{border:1px solid ${Q.l};border-radius:12px;display:grid;place-items:center;padding:3mm;height:52mm;background:#fff}.art img{max-width:100%;max-height:100%;object-fit:contain}
    .tot{display:grid;grid-template-columns:auto 1fr auto;gap:6mm;align-items:center;border-radius:16px;background:${Q.g};color:#fff;padding:12px 18px;margin:2mm 0 5mm;break-inside:avoid}
    .tot span{display:block;font-size:9px;font-weight:800;letter-spacing:3px;color:${Q.y}}.tot b{font-size:30px;font-weight:900;line-height:1}
    .szs{display:flex;flex-wrap:wrap;gap:5px}.szs i{font-style:normal;display:inline-flex;gap:5px;align-items:center;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:3px 9px;font-weight:800}.szs em{font-style:normal;color:${Q.y};font-size:9px}
    .obs{border:1px dashed ${Q.l};border-radius:12px;padding:10px 13px;white-space:pre-wrap;font-size:11px;color:#5f574e;margin-bottom:5mm;break-inside:avoid}.obs b{color:${Q.k};display:block;margin-bottom:3px;font-size:9px;letter-spacing:2px;text-transform:uppercase}
    .sign{display:grid;grid-template-columns:1.4fr 1.4fr 1fr;gap:8mm;margin-top:10mm;break-inside:avoid}.sign div{border-top:1.5px solid ${Q.k};padding-top:5px;font-size:8.5px;color:${Q.m};letter-spacing:1px;text-transform:uppercase}
    .social{display:flex;justify-content:center;align-items:center;gap:14px;font-size:10px;margin-top:7mm;padding-top:5mm;border-top:1px solid ${Q.l}}.social span{display:inline-flex;align-items:center;gap:6px}.social em{width:2px;height:13px;background:${Q.y}}`;
  }
  function os(o, ctx) {
    const client = ctx.client || {}, co = withCo(ctx.company), ps = o.pieces || [], logo = esc(abs(app.logoPrint || app.logo));
    const ORDER = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', '2', '4', '6', '8', '10', '12', '14', '16'];
    const sortSz = obj => Object.entries(obj || {}).sort((a, b) => (ORDER.indexOf(a[0]) + 1 || 99) - (ORDER.indexOf(b[0]) + 1 || 99));
    const qtyOf = p => Object.values(p.sizes || {}).reduce((a, n) => a + (Number(n) || 0), 0);
    const total = ps.reduce((a, p) => a + qtyOf(p), 0), value = ps.reduce((a, p) => a + qtyOf(p) * (Number(p.unit) || 0), 0);
    const all = {}; ps.forEach(p => Object.entries(p.sizes || {}).forEach(([k, n]) => { all[k] = (all[k] || 0) + Number(n); }));
    const ST = { aberta: 'Aberta', producao: 'Em produção', pronta: 'Pronta', entregue: 'Entregue' };
    const num = String(o.number || 0).padStart(4, '0');
    const social = `<div class="social">${co.instagram ? `<span>${ICON.ig}${esc(co.instagram)}</span>` : ''}${co.instagram && co.phone ? '<em></em>' : ''}${co.phone ? `<span>${ICON.wa}${esc(co.phone)}</span>` : ''}${!co.instagram && !co.phone ? `<span>${esc(co.name || app.name)}</span>` : ''}</div>`;
    const piece = (p, i) => `<section class="pc"><div class="pc-h"><span class="tag">PEÇA ${String(i + 1).padStart(2, '0')}</span><h2>${esc(p.model || 'Peça')}</h2><span class="q"><b>${qtyOf(p)}</b>peças</span></div>
      <div class="pc-b ${p.img ? '' : 'noimg'}"><div><table><thead><tr><th class="qt">Qtde</th><th>Modelo</th><th>Tecido</th><th>Cor</th><th class="tm">Tam.</th></tr></thead><tbody>
        ${sortSz(p.sizes).map(([k, n]) => `<tr><td class="qt">${n}</td><td>${esc(p.model || '')}</td><td>${esc(p.fabric || '—')}</td><td>${esc(p.color || '—')}</td><td class="tm"><b>${esc(k)}</b></td></tr>`).join('')}</tbody></table>
        ${p.details ? `<div class="det"><b>Detalhes:</b> ${esc(p.details)}</div>` : ''}${o.showPrices && p.unit ? `<div class="val">Valor unitário ${C.brl(p.unit)} · Subtotal <b>${C.brl(qtyOf(p) * p.unit)}</b></div>` : ''}</div>
        ${p.img ? `<div class="art"><img src="${esc(p.img)}" alt=""></div>` : ''}</div></section>`;
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>OS ${num}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700;800;900&display=swap"><style>${osCss()}</style></head><body><div class="sheet">
      <div class="band"></div>
      <div class="hd"><img src="${logo}" alt="${esc(co.name || app.name)}"><div class="box"><span class="k">Ordem de serviço</span><div class="num"><small>Nº</small>${num}</div>
        <div class="meta"><div><span>Criado em</span><b>${C.br(o.date)}</b></div><div><span>Entrega</span><b>${o.due ? C.br(o.due) : 'A combinar'}</b></div></div><span class="st">${ST[o.status] || 'Aberta'}</span></div></div>
      <div class="cli"><div><span>Cliente</span><b>${esc(client.name || 'Cliente')}</b></div><div><span>Contato</span><b>${esc(o.contact || '—')}</b></div><div><span>WhatsApp</span><b>${esc(o.phone || client.phone || '—')}</b></div></div>
      ${ps.map(piece).join('')}
      <div class="tot"><div><span>TOTAL DE PEÇAS</span><b>${total}</b></div><div class="szs">${sortSz(all).map(([k, n]) => `<i><em>${esc(k)}</em>${n}</i>`).join('')}</div>${o.showPrices && value ? `<div style="text-align:right"><span>VALOR TOTAL</span><b>${C.brl(value)}</b></div>` : '<div></div>'}</div>
      ${o.notes ? `<div class="obs"><b>Observações</b>${esc(o.notes)}</div>` : ''}
      <div class="sign"><div>Aprovação do cliente</div><div>Conferido por (produção)</div><div>Data</div></div>${social}
    </div></body></html>`;
    preview(`OS ${num} - ${client.name || 'cliente'}`, html);
  }

  // ---------- OS para os setores da produção ----------
  // 2 folhas A4, cada uma com 2 setores (Corte + Mesa / Estampa + Costura). Corta a folha no meio e entrega para cada setor.
  // Sem valores: só quantidade, modelo, cor, tamanho e a foto da arte.
  function osSectors(o, ctx, opts = {}) {
    const client = ctx.client || {}, ps = o.pieces || [], logo = esc(abs(app.logoPrint || app.logo));
    const sectors = (opts.sectors && opts.sectors.length ? opts.sectors : ['Mesa', 'Corte', 'Estampa', 'Costura']);
    const ORDER = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', '2', '4', '6', '8', '10', '12', '14', '16'];
    const sortSz = obj => Object.entries(obj || {}).filter(([, n]) => Number(n) > 0).sort((a, b) => (ORDER.indexOf(a[0]) + 1 || 99) - (ORDER.indexOf(b[0]) + 1 || 99));
    const rows = []; ps.forEach(p => sortSz(p.sizes).forEach(([k, n]) => rows.push({ n: Number(n), model: p.model || '', sub: [p.fabric, p.details].filter(Boolean).join(' · '), color: p.color || '', size: k })));
    const total = rows.reduce((a, r) => a + r.n, 0);
    const imgs = ps.flatMap(p => (Array.isArray(p.imgs) && p.imgs.length ? p.imgs : [p.img])).filter(Boolean).filter((src, i, a) => a.indexOf(src) === i).slice(0, 4); // a mesma foto em vários itens aparece uma vez só
    const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    const dm = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}/${MES[Number(m[2]) - 1]}` : ''; };
    const num = String(o.number || 0).padStart(4, '0');
    // Muitas linhas (10, 15, 20…): a letra diminui sozinha até caber tudo na metade da folha (script "fit" no fim).
    // Acima de 22 linhas, cada setor ganha a folha inteira.
    const solo = rows.length > 22;
    const block = name => `<section class="blk${solo ? ' solo' : ''}">
      <div class="bh"><img src="${logo}" alt=""><div class="bi"><div><span>Pedido</span><b>${dm(o.date)}</b></div><div><span>OS nº</span><b>${num}</b></div>${o.due ? `<div><span>Entrega</span><b>${dm(o.due)}</b></div>` : ''}</div><div class="sec">${esc(name)}</div></div>
      <div class="cl"><span>Cliente</span><b>${esc(client.name || 'Cliente')}</b>${o.contact ? `<em>Contato: ${esc(o.contact)}</em>` : ''}</div>
      <div class="bd${imgs.length ? '' : ' noimg'}"><table><thead><tr><th class="q">QTDE</th><th>MODELO</th><th class="c">COR</th><th class="t">TAMANHO</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td class="q">${r.n}</td><td>${esc(r.model)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</td><td class="c">${esc(r.color || '—')}</td><td class="t">${esc(r.size)}</td></tr>`).join('') || '<tr><td colspan="4" class="emp">Sem peças</td></tr>'}
        </tbody><tfoot><tr><td class="q">${total}</td><td colspan="3">peças no total</td></tr></tfoot></table>
        ${imgs.length ? `<div class="art">${imgs.map(src => `<div><img src="${esc(src)}" alt=""></div>`).join('')}</div>` : ''}</div>
      ${o.notes || o.createdBy ? `<div class="ob">${o.notes ? `<b>Obs.:</b> ${esc(o.notes)}` : ''}${o.createdBy ? `<span class="fb">Feito por ${esc(o.createdBy)}</span>` : ''}</div>` : ''}</section>`;
    const pages = []; const per = solo ? 1 : 2; for (let i = 0; i < sectors.length; i += per) pages.push(sectors.slice(i, i + per));
    const G = '#4e8a10', Y = '#f5c518';
    const css = `@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0}body{font:12px/1.35 Montserrat,Arial,Helvetica,sans-serif;color:#2b2724;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    @media screen{body{background:#e9e4da;padding:18px 0}.pg{margin:0 auto 18px;box-shadow:0 6px 28px rgba(60,45,20,.18)}}
    .pg{width:210mm;height:296.6mm;background:#fff;display:flex;flex-direction:column;overflow:hidden;page-break-after:always;break-after:page}.pg:last-child{page-break-after:auto;break-after:auto}
    .blk{height:50%;padding:9mm 11mm 7mm;display:flex;flex-direction:column;gap:3mm;overflow:hidden;position:relative}
    .blk+.blk{border-top:1.5px dashed #9a9086}.blk+.blk:before{content:'✂  corte aqui';position:absolute;top:-8px;left:50%;transform:translateX(-50%);background:#fff;padding:0 8px;font-size:9px;letter-spacing:2px;color:#9a9086;text-transform:uppercase}
    .bh{display:flex;align-items:center;gap:6mm;border-bottom:3px solid ${G};padding-bottom:2.5mm}.bh img{height:13mm;max-width:38mm;object-fit:contain}
    .bi{display:flex;gap:6mm;flex:1}.bi span,.cl span{display:block;font-size:8px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#8a8178}.bi b{font-size:15px}
    .sec{background:${Y};color:#2b2724;font-weight:900;font-size:22px;letter-spacing:3px;text-transform:uppercase;padding:2mm 6mm;border-radius:3mm}
    .cl{display:flex;align-items:baseline;gap:3mm;background:#eef5e4;border-radius:2mm;padding:2mm 4mm}.cl b{font-size:16px}.cl em{margin-left:auto;font-style:normal;font-size:11px;color:#5f574e}
    .bd{display:flex;gap:5mm;flex:1;min-height:0}.bd table{flex:1;border-collapse:collapse;align-self:flex-start}
    th{background:${G};color:#fff;font-size:10px;letter-spacing:1px;padding:1.8mm 2.5mm;text-align:left}td{border-bottom:1px solid #d8e6c7;padding:1.6mm 2.5mm;font-size:13px;vertical-align:middle}
    tbody tr:nth-child(even) td{background:#f7faf2}td small{display:block;font-size:9.5px;color:#7a7168}
    .q{width:15mm;text-align:center;font-weight:800}.c{width:28mm}.t{width:24mm;text-align:center;font-weight:900;font-size:14px}th.t,th.c{font-size:10px}
    tfoot td{border:0;border-top:2px solid ${G};font-weight:800;background:none!important}tfoot .q{font-size:15px;color:${G}}.emp{text-align:center;color:#999}
    .art{width:44mm;display:flex;flex-direction:column;gap:2mm}.art div{flex:1;min-height:0;max-height:38mm;border:1px solid #e8e0d0;border-radius:2mm;display:flex;align-items:center;justify-content:center;padding:1mm;background:#fbf8f1}.art img{max-width:100%;max-height:100%;object-fit:contain}
    .ob{font-size:10.5px;color:#4a443e;border-top:1px dashed #e0d7c6;padding-top:1.5mm;max-height:12mm;overflow:hidden;display:flex;gap:4mm}.ob .fb{margin-left:auto;color:#8a8178;white-space:nowrap}
    .blk.solo{height:100%}
    .f1 td{padding:1.1mm 2.5mm;font-size:12px}.f1 .t{font-size:13px}
    .f2 td{padding:.8mm 2.2mm;font-size:11px}.f2 .t{font-size:12px}.f2 td small{display:inline;margin-left:4px}.f2 .art{width:36mm}
    .f3 td{padding:.5mm 2mm;font-size:10px;line-height:1.2}.f3 .t{font-size:11px}.f3 td small{display:inline;margin-left:4px;font-size:8.5px}.f3 .art{width:30mm}.f3 th{padding:1.2mm 2mm}
    .f4 td{padding:.3mm 1.8mm;font-size:9px;line-height:1.15}.f4 .t{font-size:10px}.f4 td small{display:inline;margin-left:3px;font-size:8px}.f4 .art{width:26mm}.f4 th{padding:1mm 2mm;font-size:9px}.f4 .bh img{height:10mm}.f4 .sec{font-size:18px}
    .f5 td{padding:.2mm 1.5mm;font-size:8px;line-height:1.1}.f5 .t{font-size:9px}.f5 td small{display:inline;margin-left:3px;font-size:7px}.f5 .art{width:22mm}.f5 th{padding:.8mm 2mm;font-size:8px}.f5 .bh img{height:9mm}.f5 .sec{font-size:16px}.f5 .cl b{font-size:13px}`;
    // Ajusta o tamanho da letra até a tabela inteira (com o total) caber no bloco. Nada fica cortado.
    const fit = `<script>(function(){function fit(){document.querySelectorAll('.blk').forEach(function(b){for(var i=1;i<=5;i++)b.classList.remove('f'+i);var t=b.querySelector('table');if(!t)return;var over=function(){var bd=b.querySelector('.bd'),ob=b.querySelector('.ob');return t.getBoundingClientRect().bottom>(ob?ob.getBoundingClientRect().top:b.getBoundingClientRect().bottom-4)+0.5||bd.scrollHeight>bd.clientHeight+1;};for(var l=1;l<=5&&over();l++){if(l>1)b.classList.remove('f'+(l-1));b.classList.add('f'+l);}});}fit();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);window.addEventListener('load',fit);})();<\/script>`;
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>OS ${num} setores</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700;800;900&display=swap"><style>${css}</style></head><body>
      ${pages.map(pair => `<div class="pg">${pair.map(block).join('')}</div>`).join('')}${fit}</body></html>`;
    preview(`OS ${num} - setores - ${client.name || 'cliente'}`, html, [opts.edit && { label: '✎ Editar OS', onClick: opts.edit }].filter(Boolean), { pages: '.pg', fileName: `OS ${num} - ${client.name || 'cliente'}` });
  }

  function bars(rows, money = true) {
    const max = Math.max(1, ...rows.map(r => r.value));
    return rows.length ? `<div class="bars">${rows.map(r => `<div class="bar"><span>${esc(r.label)}</span><div class="track"><div class="fill" style="width:${(r.value / max * 100).toFixed(1)}%"></div></div><b style="text-align:right">${money ? C.brl(r.value) : r.value + ' pç'}</b></div>`).join('')}</div>` : '<p style="color:#888">Nada no período.</p>';
  }
  function report(r, ctx) {
    const body = `${head(ctx)}<div class="title"><h1>RELATÓRIO${ctx.areaLabel ? ' · ' + esc(ctx.areaLabel.toUpperCase()) : ''}</h1><span>${C.br(r.from)} a ${C.br(r.to)}</span></div>
      ${ctx.area !== 'terceirizacao' ? `<div class="cards"><div><span>Vendido</span><b>${C.brl(r.sold)}</b><small>${r.soldCount} pedidos · ${r.soldPieces} peças</small></div><div><span>Já recebido dessas vendas</span><b>${C.brl(r.soldPaid)}</b></div><div><span>Falta receber dessas vendas</span><b>${C.brl(r.soldOpen)}</b></div></div>` : ''}
      <div class="cards"><div><span>Entrou</span><b>${C.brl(r.income)}</b></div><div><span>Saiu</span><b>${C.brl(r.expense)}</b></div><div><span>Saldo</span><b style="color:${r.balance < 0 ? '#c62828' : '#2e7d32'}">${C.brl(r.balance)}</b></div><div><span>A receber (fim do período)</span><b>${C.brl(r.receivable)}</b></div></div>
      ${ctx.area !== 'terceirizacao' && r.soldByClient.length ? `<div class="sec"><h2>Vendas por cliente</h2>${bars(r.soldByClient)}</div>` : ''}
      <div class="sec"><h2>Entradas por forma</h2>${bars(r.byMethod)}</div>
      <div class="sec"><h2>Custos por categoria</h2>${bars(r.byCategory)}</div>
      <div class="sec"><h2>Produção: ${r.production.total} peças</h2>${bars(ctx.area === 'producao' ? r.production.byProduct : ctx.area === 'terceirizacao' ? r.production.byService : r.production.byService.concat(r.production.byProduct), false)}</div>
      <div class="sec"><h2>Peças por cliente</h2>${bars(r.production.byClient, false)}</div>
      <div class="foot">Gerado em ${new Date().toLocaleString('pt-BR')}</div>`;
    preview(`Relatorio ${ctx.areaLabel ? ctx.areaLabel + ' ' : ''}${r.from} a ${r.to}`, doc('Relatório', baseCss(), body));
  }

  function label(job, ctx) {
    const services = (job.lines || []).map(l => `${esc(l.name)}: <b>${C.qtyOf(l.qty)} pç</b>`).join('<br>');
    const css = baseCss('100mm 60mm') + `.lab{border:2px solid #111;border-radius:6px;padding:6px 8px;height:51mm;display:flex;flex-direction:column;gap:3px;font-size:12px}.lab .c{font-size:18px;font-weight:800;line-height:1.1}.lab .h{display:flex;justify-content:space-between;font-size:10px;color:#444}.lab .p{margin-top:auto;font-size:20px;font-weight:900}`;
    const body = `<div class="lab"><div class="h"><span>${esc((ctx.company || {}).name || app.name)}</span><span>Lote #${esc(job.number || '')}</span></div><div class="c">${esc((ctx.client || {}).name || 'Cliente')}</div><div>${services}</div><div class="h"><span>Entrada ${C.br(job.date)}</span><span>Prazo ${C.br(job.due)}</span></div><div class="p">${C.piecesOf(job.lines)} peças</div></div>`;
    preview(`Etiqueta lote ${job.number || ''}`, doc('Etiqueta', css, body));
  }

  window.CamomilaPDF = { preview, quote: quoteCard, quoteA4: quote, quoteImage: drawQuote, os, osSectors, report, label };
})();
