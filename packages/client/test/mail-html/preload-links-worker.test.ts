// @vitest-environment node
import { installMailDom } from '@relay/client/mail-dom';
import { buildNativeMailPage, MAIL_PAPER, prepareNativeMail } from '@relay/client/mail-html';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { dangerIn, NO_DANGER } from '../support/mail-danger';

const HINTS = [
  '<link rel="preconnect" href="https://evil.example/">',
  '<link rel="dns-prefetch" href="//evil.example">',
  '<LINK REL="PRECONNECT" HREF="https://evil.example/">',
  '<link rel="preload" as="image" href="https://evil.example/p.png">',
  '<link rel="prefetch" href="https://evil.example/next">',
].join('');

const MAIL = `<html><head>${HINTS}</head><body><p>Ahoj</p>${HINTS}</body></html>`;

describe('resource hint links under the worker DOM', () => {
  beforeAll(() => {
    vi.stubGlobal('DOMParser', undefined);
    installMailDom(globalThis);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it.each([false, true])(
    'drops preconnect and dns-prefetch links (allowRemote %s)',
    (allowRemote) => {
      const mail = prepareNativeMail(MAIL, MAIL_PAPER);
      expect(mail.status).toBe('ready');
      if (mail.status !== 'ready') {
        return;
      }

      const page = buildNativeMailPage(mail.html, { allowRemote, look: mail.look });

      expect(page).not.toMatch(/<link/i);
      expect(page).not.toContain('evil.example');
      expect(page).toContain('Ahoj');
      expect(dangerIn(page)).toStrictEqual(NO_DANGER);
    },
  );
});
