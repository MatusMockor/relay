export interface LookupOptions {
  family?: number;
  all?: boolean;
}

export interface LookupAddress {
  address: string;
  family: number;
}

export const addressFamily = (host: string): number => (host.includes(':') ? 6 : 4);

export const lookupAddress = (host: string): LookupAddress => ({
  address: host,
  family: addressFamily(host),
});

export function lookup(
  host: string,
  options: LookupOptions & { all: true },
): Promise<LookupAddress[]>;
export function lookup(host: string, options?: LookupOptions | number): Promise<LookupAddress>;
export function lookup(
  host: string,
  options?: LookupOptions | number,
): Promise<LookupAddress | LookupAddress[]> {
  if (typeof options === 'object' && options.all === true) {
    return Promise.resolve([lookupAddress(host)]);
  }
  return Promise.resolve(lookupAddress(host));
}

export const resolve = (host: string): Promise<string[]> => Promise.resolve([host]);
export const resolve4 = resolve;
export const resolve6 = (): Promise<string[]> => Promise.resolve([]);

export default { lookup, resolve, resolve4, resolve6 };
