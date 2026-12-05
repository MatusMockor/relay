import { buildMailDocument, type MailDocumentOptions } from './html-mail';
import type { SafeMailHtml } from './safe-mail-html';

const TEXT_SIZE_STYLE =
  '<style>html{-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important}</style>';

export const buildMailPage = (html: SafeMailHtml, options: MailDocumentOptions): string =>
  buildMailDocument(html, options).replace('</head>', `${TEXT_SIZE_STYLE}</head>`);
