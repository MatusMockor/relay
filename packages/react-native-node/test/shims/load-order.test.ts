import { createContext, runInContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { bundleScript } from '../support/bundle-graph';

interface LoadedShims {
  util: { format: (...args: unknown[]) => string; debuglog: unknown };
  url: { URL: unknown; parse: (input: string) => { hostname: string | null } };
  NamedURL: typeof URL;
  installWorkerGlobals: (native: { getRandomValues: undefined; log: () => void }) => void;
}

const ENTRY = `
import util from './src/shims/util.ts';
import url, { URL as NamedURL } from './src/shims/url.ts';
import { installWorkerGlobals } from './src/index.ts';
globalThis.loaded = { util, url, NamedURL, installWorkerGlobals };
`;

const loadIntoBareRuntime = async () => {
  const context = createContext({});
  const before = runInContext('[typeof process, typeof URL, typeof Buffer]', context) as string[];
  runInContext(await bundleScript(ENTRY), context);
  return { context, before, loaded: Reflect.get(context, 'loaded') as LoadedShims };
};

describe('shims loaded before the worker globals', () => {
  it('load util without a process global', async () => {
    const { before, loaded, context } = await loadIntoBareRuntime();

    expect(before).toEqual(['undefined', 'undefined', 'undefined']);
    expect(loaded.util.format('%s=%d', 'a', 1)).toBe('a=1');
    expect(typeof loaded.util.debuglog).toBe('function');
    expect(runInContext('process.platform', context)).toBe('ios');
  });

  it('resolve URL from the globals installed later', async () => {
    const { loaded } = await loadIntoBareRuntime();
    const log = vi.fn();

    expect(loaded.url.URL).toBeUndefined();
    expect(() => new loaded.NamedURL('http://example.com')).toThrow('URL is not installed');
    expect(loaded.url.parse('smtp://Mail.Example.com:25').hostname).toBe('mail.example.com');

    loaded.installWorkerGlobals({ getRandomValues: undefined, log });
    const named = new loaded.NamedURL('http://bücher.example/a');

    expect(typeof loaded.url.URL).toBe('function');
    expect(named.hostname).toBe('xn--bcher-kva.example');
    expect(named instanceof loaded.NamedURL).toBe(true);
    expect(log).toHaveBeenCalledTimes(1);
  });
});
