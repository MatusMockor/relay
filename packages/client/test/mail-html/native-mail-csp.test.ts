import {
  buildNativeMailPage,
  MAIL_PAPER,
  mailCsp,
  mailLook,
  nativeMailCsp,
  safeMailHtml,
} from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';

const FONT_MAIL =
  '<style>@font-face{font-family:A;src:url(https://fonts.example/a.woff2)}</style><p style="font-family:A">Ahoj</p>';

const directive = (csp: string, name: string): string =>
  csp.split('; ').find((part) => part.startsWith(`${name} `)) ?? '';

const cspOf = (page: string): string | null =>
  new DOMParser()
    .parseFromString(page, 'text/html')
    .querySelector('meta[http-equiv="Content-Security-Policy"]')
    ?.getAttribute('content') ?? null;

describe('native mail CSP', () => {
  it('keeps remote fonts blocked after image consent', () => {
    const csp = nativeMailCsp(true);

    expect(directive(csp, 'img-src')).toBe('img-src data: cid: https: http:');
    expect(directive(csp, 'font-src')).toBe('font-src data:');
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'none'");
    expect(csp).toContain("form-action 'none'");
    expect(csp).toContain("base-uri 'none'");
  });

  it('blocks remote images before consent', () => {
    expect(directive(nativeMailCsp(false), 'img-src')).toBe('img-src data: cid:');
    expect(directive(nativeMailCsp(false), 'font-src')).toBe('font-src data:');
    expect(directive(nativeMailCsp(false), 'base-uri')).toBe("base-uri 'none'");
  });

  it.each([false, true])('puts the native CSP on the page when remote is %s', (allowRemote) => {
    const html = safeMailHtml(FONT_MAIL);
    const page = buildNativeMailPage(html, { allowRemote, look: mailLook(html, MAIL_PAPER) });

    expect(cspOf(page)).toBe(nativeMailCsp(allowRemote));
  });

  it('keeps the desktop CSP unchanged', () => {
    expect(mailCsp(true)).not.toContain('base-uri');
    expect(directive(mailCsp(true), 'font-src')).toBe('font-src data: https:');
    expect(directive(mailCsp(false), 'font-src')).toBe('font-src data:');
  });
});
