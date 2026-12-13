import { buildNativeMailPage, prepareNativeMail } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { DARK } from '../support/mail-fixtures';
import { newActiveCss } from '../support/active-css';
import {
  BREAKOUT_BAND,
  COMMENT_JOINS,
  OPEN_STYLE_END,
  STYLE_BREAKOUTS,
} from '../support/style-breakouts';

const DARK_DESIGNED = { darkDesigned: true } as const;

const pageOf = (html: string, allowRemote: boolean): { kind: string; page: Document } => {
  const mail = prepareNativeMail(html, DARK, DARK_DESIGNED);
  expect(mail.status).toBe('ready');
  const kind = mail.status === 'ready' ? mail.look.kind : '';
  const page =
    mail.status === 'ready' ? buildNativeMailPage(mail.html, { allowRemote, look: mail.look }) : '';
  return { kind, page: new DOMParser().parseFromString(page, 'text/html') };
};

const handlersIn = (document: Document): string[] =>
  [...document.querySelectorAll('*')].flatMap((element) =>
    element.getAttributeNames().filter((name) => name.toLowerCase().startsWith('on')),
  );

describe('rewritten style sheets', () => {
  it.each(STYLE_BREAKOUTS)('keep everything inside the style element: %s', (_name, html) => {
    for (const allowRemote of [false, true]) {
      const { kind, page } = pageOf(html, allowRemote);
      expect(['plain', 'darkened']).toContain(kind);
      expect(page.querySelectorAll('img')).toHaveLength(0);
      expect(handlersIn(page)).toEqual([]);
      expect(page.body.querySelectorAll('style')).toHaveLength(1);
      expect(page.body.querySelector('p.a')?.textContent).toBe('A');
      page.querySelectorAll('style').forEach((style) => {
        expect(style.textContent).not.toMatch(/<\/style/i);
      });
    }
  });

  it.each(COMMENT_JOINS)('never joins CSS tokens across a comment: %s', (_name, html) => {
    for (const allowRemote of [false, true]) {
      const { page } = pageOf(html, allowRemote);
      const output = page.documentElement.outerHTML;
      expect(newActiveCss(html, output)).toEqual([]);
      expect(output).not.toMatch(/(?:^|[;{"\s])color\s*:\s*red/i);
    }
  });

  it('keeps the comment that splits the style end in the rewritten sheet', () => {
    const { page } = pageOf(`${BREAKOUT_BAND}<style>.a{color:#111}</sty/**/le>{}</style>`, true);

    expect(page.body.querySelector('style')?.textContent).toContain('</sty/**/le>');
  });

  it('refuses to rewrite a sheet that already holds a style end', () => {
    expect(pageOf(OPEN_STYLE_END, false).kind).toBe('designed');
    expect(pageOf(`${BREAKOUT_BAND}${OPEN_STYLE_END}`, false).kind).toBe('designed');
  });
});
