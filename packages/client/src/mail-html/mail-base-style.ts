import type { MailLook } from './mail-palette';

const FONT = '14px/1.5 -apple-system,"Segoe UI",Inter,sans-serif';

const centered = (look: MailLook): string =>
  look.kind === 'designed' ? ';margin-left:auto;margin-right:auto' : '';

export const mailBaseStyle = (look: MailLook): string => {
  const { scheme, background, text, link, muted, line } = look.palette;
  return [
    `:root{--relay-mail-muted:${muted};--relay-mail-line:${line}}`,
    `html:root:root{color-scheme:${scheme}!important}`,
    `html{margin:0;padding:0;background:${background};overflow:hidden!important}`,
    `body{display:flow-root;margin:0;padding:16px;color:${text};font:${FONT};overflow-wrap:anywhere}`,
    'img{max-width:100%;height:auto}',
    `a{color:${link};text-decoration-thickness:1px;text-underline-offset:2px}`,
    `body>*{max-width:680px${centered(look)}}`,
  ].join('');
};
