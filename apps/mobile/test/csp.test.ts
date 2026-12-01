import { expect, it } from 'vitest';
import { MOBILE_CSP, mobileCspPlugin } from '../mobile-csp';

const directives = MOBILE_CSP.split('; ');

it('allows only bundled code and no connections', () => {
  expect(directives).toEqual(
    expect.arrayContaining([
      "script-src 'self'",
      "connect-src 'none'",
      "img-src 'self' data: https: http:",
      "frame-src 'self' blob:",
    ]),
  );
});

it('keeps the remaining desktop restrictions', () => {
  expect(directives).toEqual(
    expect.arrayContaining([
      "default-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
    ]),
  );
});

it('keeps remote fonts out of mails, whose frames inherit the policy', () => {
  expect(directives).toContain("default-src 'self'");
  const fonts = directives.filter((directive) => /^font-src\b/i.test(directive));
  fonts.forEach((directive) => {
    expect(directive).toMatch(/^font-src(?: (?:'self'|'none'))+$/);
  });
});

it('leaves the development server without a policy', () => {
  expect(mobileCspPlugin().apply).toBe('build');
});
