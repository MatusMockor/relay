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

it('leaves the development server without a policy', () => {
  expect(mobileCspPlugin().apply).toBe('build');
});
