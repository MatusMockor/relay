// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import { MOBILE_CSP } from '../mobile-csp';

const root = fileURLToPath(new URL('..', import.meta.url));

describe('built page', () => {
  const sources = new Map<string, string>();

  beforeAll(async () => {
    const result = await build({ root, logLevel: 'silent', build: { write: false } });
    const outputs = [result].flat().filter((item): item is Rollup.RollupOutput => 'output' in item);
    outputs
      .flatMap(({ output }) => output)
      .forEach((file) => {
        sources.set(file.fileName, file.type === 'asset' ? String(file.source) : file.code);
      });
  });

  it('contains the content security policy before anything it loads', () => {
    const html = (sources.get('index.html') ?? '').replaceAll('&#39;', "'");
    const policy = html.indexOf(
      `<meta http-equiv="Content-Security-Policy" content="${MOBILE_CSP}">`,
    );
    expect(policy).toBeGreaterThan(0);
    expect(policy).toBeLessThan(html.indexOf('<script'));
    expect(policy).toBeLessThan(html.indexOf('rel="stylesheet"'));
  });

  it('keeps fonts out of data URLs, which the policy blocks', () => {
    const css = [...sources].filter(([name]) => name.endsWith('.css')).map(([, code]) => code);
    expect(css).toHaveLength(1);
    expect(css.join('')).toContain('.woff2');
    expect(css.join('')).not.toContain('url(data:');
  });
});
