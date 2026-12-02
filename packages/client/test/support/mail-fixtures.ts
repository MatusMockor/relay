import type { MailPalette } from '@relay/client/mail-html';

export const DARK: MailPalette = {
  scheme: 'dark',
  background: '#101319',
  text: '#f1f3f8',
  link: '#8ea2ff',
  muted: '#9096a6',
  line: '#252b39',
};

export const LIGHT: MailPalette = {
  ...DARK,
  scheme: 'light',
  background: '#fcfcfd',
  text: '#15171c',
};

export const OUTLOOK_INVITE = [
  '<html><head><style>',
  'p.MsoNormal{margin:0cm;font-size:11pt;font-family:"Calibri",sans-serif;color:black}',
  'a:link, span.MsoHyperlink{mso-style-priority:99;color:#0563C1;text-decoration:underline}',
  'a:visited{color:#954F72}',
  '</style></head>',
  '<body lang="EN-US" link="#0563C1" vlink="#954F72" style="word-wrap:break-word">',
  '<p class="MsoNormal" style="color:#242424">Ahoj, posielam pozvánku.</p>',
  '<div style="border:solid #E1DFDD 1.0pt;padding:8px;background-color:white">',
  '<span style="font-size:24px;font-weight:700;color:rgb(36, 36, 36)">Microsoft Teams</span>',
  '<a href="https://teams.microsoft.com/l/meetup-join/1"><span style="color:#5B5FC7">Pripojiť sa</span></a>',
  '<span style="font-size:14px;color:#616161">ID schôdze: 123 456</span>',
  '<font color="windowtext">Koniec</font>',
  '</div></body></html>',
].join('');

export const NEWSLETTER = [
  '<table width="100%" bgcolor="#1a73e8"><tr><td style="color:#ffffff">Novinky</td></tr>',
  '<tr><td style="background-color:#fef3c7;color:#92400e">Akcia týždňa</td></tr></table>',
].join('');

export const GOOGLE_CALENDAR = [
  '<style>@media (prefers-color-scheme: dark){.body-container{color:#e8eaed!important}}</style>',
  '<div class="body-container" style="color:#3c4043">',
  '<h2 style="color:#3c4043">Porada tímu</h2>',
  '<a href="https://calendar.google.com/event?eid=1" style="color:#1a73e8">Pripojiť sa</a>',
  '</div>',
].join('');
