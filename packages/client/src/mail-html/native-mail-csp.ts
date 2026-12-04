import { mailCsp } from './html-mail';

const NATIVE_FONT_SRC = 'font-src data:';

export const nativeMailCsp = (allowRemote: boolean): string =>
  mailCsp(allowRemote)
    .split('; ')
    .map((directive) => (directive.startsWith('font-src ') ? NATIVE_FONT_SRC : directive))
    .join('; ');
