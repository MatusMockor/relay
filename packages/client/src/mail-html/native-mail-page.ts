import type { MailLook } from './mail-palette';
import { buildMailPage } from './mail-page';
import { nativeMailCsp } from './native-mail-csp';
import type { SafeMailHtml } from './safe-mail-html';

export interface NativeMailPageOptions {
  readonly allowRemote: boolean;
  readonly look: MailLook;
}

export const NATIVE_HEIGHT_STYLE =
  '<style>html,body{height:auto!important;min-height:0!important}</style>';

export const buildNativeMailPage = (
  html: SafeMailHtml,
  { allowRemote, look }: NativeMailPageOptions,
): string =>
  buildMailPage(html, { allowRemote, look, csp: nativeMailCsp }).replace(
    '</head>',
    `${NATIVE_HEIGHT_STYLE}</head>`,
  );
