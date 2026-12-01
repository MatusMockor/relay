import type { Plugin } from 'vite';

export const MOBILE_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https: http:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-src 'self' blob:",
  "form-action 'none'",
  "worker-src 'self'",
].join('; ');

export const mobileCspPlugin = (): Plugin => ({
  name: 'relay:mobile-csp',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: MOBILE_CSP },
      injectTo: 'head-prepend',
    },
  ],
});
