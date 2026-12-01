import dns, { type LookupAddress } from 'node:dns';
import { vi } from 'vitest';

type LookupCallback = (error: null, addresses: LookupAddress[]) => void;

export const stubLookup = (addresses: LookupAddress[]) =>
  vi.spyOn(dns, 'lookup').mockImplementation((...args: unknown[]) => {
    (args.at(-1) as LookupCallback)(null, addresses);
  });

export const hangLookup = () => vi.spyOn(dns, 'lookup').mockImplementation(() => undefined);
