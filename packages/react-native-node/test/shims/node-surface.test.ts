import { describe, expect, it } from 'vitest';
import { AsyncLocalStorage } from '../../src/shims/async-hooks';
import dns from '../../src/shims/dns';
import { lookup } from '../../src/shims/dns-promises';
import os from '../../src/shims/os';
import process, { nextTick } from '../../src/shims/process';

describe('process shim', () => {
  it('runs nextTick callbacks as microtasks in order', async () => {
    const order: string[] = [];
    setTimeout(() => order.push('timeout'), 0);
    nextTick((value) => order.push(String(value)), 'first');
    process.nextTick(() => order.push('second'));
    await Promise.resolve();
    order.push('after microtasks');
    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(order).toEqual(['first', 'second', 'after microtasks', 'timeout']);
  });

  it('describes an iOS process without environment', () => {
    expect(process.env).toEqual({});
    expect(process.platform).toBe('ios');
    expect(process.versions.node).toBe('22.0.0');
  });
});

describe('dns shim', () => {
  it('passes host names through for the socket host to resolve', async () => {
    const single = await new Promise<unknown[]>((resolve) => {
      dns.lookup('imap.example.com', {}, (...args) => {
        resolve(args);
      });
    });
    const all = await new Promise<unknown[]>((resolve) => {
      dns.lookup('imap.example.com', { all: true }, (...args) => {
        resolve(args);
      });
    });

    expect(single).toEqual([null, 'imap.example.com', 4]);
    expect(all).toEqual([null, [{ address: 'imap.example.com', family: 4 }]]);
    await expect(lookup('::1')).resolves.toEqual({ address: '::1', family: 6 });
  });
});

describe('async_hooks shim', () => {
  it('keeps the store for the run and restores it afterwards', async () => {
    const storage = new AsyncLocalStorage<string>();
    const seen = await storage.run('outer', async () => {
      await Promise.resolve();
      return storage.getStore();
    });

    expect(seen).toBe('outer');
    expect(storage.getStore()).toBeUndefined();
    expect(() => storage.run('failing', () => JSON.parse('{') as unknown)).toThrow(SyntaxError);
    expect(storage.getStore()).toBeUndefined();
  });
});

describe('os shim', () => {
  it('leaves network interfaces unknown so nodemailer tries every family', () => {
    expect(os.networkInterfaces()).toBeUndefined();
    expect(os.hostname()).toBe('relay-mobile.local');
  });
});
