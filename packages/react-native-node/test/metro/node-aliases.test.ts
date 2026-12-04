import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { nodeAliases } from '../../src/metro/node-aliases.cjs';
import { bundleInputs } from '../support/bundle-graph';

const SHIM_ROOT = fileURLToPath(new URL('../../src/shims', import.meta.url));

describe('nodeAliases', () => {
  const aliases = nodeAliases();

  it('points every alias at a path on disk', () => {
    const missing = Object.entries(aliases).filter(([, target]) => !existsSync(target));

    expect(missing).toEqual([]);
  });

  it('maps node: prefixed and bare names to the same file', () => {
    expect(aliases['node:net']).toBe(aliases.net);
    expect(aliases['node:crypto']).toBe(aliases.crypto);
    expect(aliases['node:dns/promises']).toBe(aliases['dns/promises']);
    expect(aliases['better-sqlite3']).toBe(aliases.fs);
  });

  it('maps net and tls to the socket relay shims', () => {
    expect(aliases.net).toMatch(/[\\/]src[\\/]sockets[\\/]net-shim\.ts$/);
    expect(aliases['node:tls']).toMatch(/[\\/]src[\\/]sockets[\\/]tls-shim\.ts$/);
  });

  it('maps streams and events to the browser packages', () => {
    expect(realpathSync(aliases.stream ?? '')).toMatch(/readable-stream@4\.8\.0/);
    expect(realpathSync(aliases.events ?? '')).toMatch(/events@3\.3\.0/);
    expect(realpathSync(aliases.path ?? '')).toMatch(/path-browserify@1\.0\.1/);
    expect(realpathSync(aliases.zlib ?? '')).toMatch(/browserify-zlib@0\.2\.0/);
    expect(realpathSync(aliases.string_decoder ?? '')).toMatch(/string_decoder@1\.3\.0/);
  });

  it('never points into whatwg-url', () => {
    const intoWhatwgUrl = Object.values(aliases).filter((target) =>
      /node_modules[\\/]whatwg-url[\\/]/.test(realpathSync(target)),
    );

    expect(intoWhatwgUrl).toEqual([]);
  });

  it('places shims under a custom root', () => {
    expect(nodeAliases('/shims/').crypto).toBe('/shims/crypto.ts');
    expect(aliases.crypto).toBe(`${SHIM_ROOT}/crypto.ts`);
  });

  it('bundles every alias target for React Native without Node built-ins', async () => {
    const targets = [...new Set(Object.values(aliases))];

    await expect(bundleInputs(targets)).resolves.not.toHaveLength(0);
  });
});
