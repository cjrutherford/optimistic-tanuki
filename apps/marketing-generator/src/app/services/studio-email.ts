import { blueprint, type Piece } from './studio';
import { emailDraft } from './email-draft';
import { actionUrl } from './export-content';
import { contrast } from './campaign-palette';
import { eventLine } from './studio-formats';

function escape(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
export function emailContent(p: Piece, mime = false) {
  const url = actionUrl(p.link),
    opt = actionUrl(p.unsubscribe);
  const technical = p.style === blueprint;
  const photo = p.photo || p.logo;
  const src = mime ? '../artwork.png' : photo;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(
    p.headline
  )}</title></head>
 <body style="margin:0;background:#eee;font-family:Arial,sans-serif">
 <div style="display:none;max-height:0;overflow:hidden">${escape(
   p.preheader
 )}</div>
 <table role="presentation" align="center" width="100%" style="max-width:640px;background:${
   p.paper
 };color:${
    p.ink
  };margin:auto;overflow-wrap:anywhere"><tr><td style="padding:28px">
 <div style="border-top:5px solid ${
   p.accent
 };padding:18px 0 0;font-size:18px"><strong>${escape(p.name)}</strong></div>
 ${
   photo
     ? '<img alt="" width="580" style="display:block;margin:20px auto;width:100%;height:auto;max-width:' +
       (p.photo ? '580' : '130') +
       'px" src="' +
       escape(src) +
       '">'
     : ''
 }
 <h1 style="line-height:1.13;font-family:${
   technical ? 'Arial,sans-serif' : 'Georgia,serif'
 };font-size:34px">${escape(p.headline)}</h1>
 <p style="font-size:18px;line-height:1.55">${escape(p.body).replace(
   /\n/g,
   '<br>'
 )}</p>
 <p>${escape(eventLine(p))}</p>
 <a href="${escape(url)}" style="display:inline-block;background:${
    p.accent
  };color:${contrast(
    p.accent
  )};padding:14px 22px;text-decoration:none;font-weight:bold">${escape(
    p.action
  )}</a>
 <p style="margin-top:36px;padding-top:18px;border-top:1px solid ${
   p.accent
 };font-size:14px;line-height:1.6">${escape(
    p.footer
  )} · <a style="color:inherit" href="${escape(opt)}">Unsubscribe</a></p>
 </td></tr></table></body></html>`;
  return mime
    ? emailDraft(
        p.headline,
        [
          p.preheader,
          p.body,
          eventLine(p),
          p.action,
          url,
          p.footer,
          'Unsubscribe ' + opt,
        ]
          .filter(Boolean)
          .join('\n\n'),
        html,
        photo?.split(',')[1]
      )
    : html;
}
