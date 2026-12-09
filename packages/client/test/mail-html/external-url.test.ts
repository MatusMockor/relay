import { isExternalUrl } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';

describe('external links', () => {
  it.each(['http://relay.app', 'https://relay.app/a?b=c', 'HTTPS://relay.app', 'mailto:a@b.sk'])(
    'accepts %s',
    (url) => {
      expect(isExternalUrl(url)).toBe(true);
    },
  );

  it.each([
    '',
    '/settings',
    'relay.app',
    '//relay.app',
    'https://',
    'httpsx://relay.app',
    'javascript:alert(1)',
    'data:text/html,x',
    'file:///etc/hosts',
    'capacitor://localhost',
    'tel:+421900000000',
  ])('ignores %s', (url) => {
    expect(isExternalUrl(url)).toBe(false);
  });
});
