import promises, { addressFamily, lookupAddress, type LookupOptions } from './dns-promises';

type ResolveCallback = (error: Error | null, addresses: string[]) => void;
type LookupCallback = (error: Error | null, address: unknown, family?: number) => void;

const later = (job: () => void): void => {
  setTimeout(job, 0);
};

export const resolve = (host: string, callback: ResolveCallback): void => {
  later(() => {
    callback(null, [host]);
  });
};

export const resolve4 = resolve;

export const resolve6 = (_host: string, callback: ResolveCallback): void => {
  later(() => {
    callback(null, []);
  });
};

export const lookup = (
  host: string,
  options: LookupOptions | number | LookupCallback,
  callback?: LookupCallback,
): void => {
  const done = typeof options === 'function' ? options : callback;
  const all = typeof options === 'object' && options.all === true;
  later(() => {
    if (all) {
      done?.(null, [lookupAddress(host)]);
      return;
    }
    done?.(null, host, addressFamily(host));
  });
};

export const NODATA = 'ENODATA';
export const NOTFOUND = 'ENOTFOUND';
export const NOTIMP = 'ENOTIMP';
export const SERVFAIL = 'ESERVFAIL';
export const CONNREFUSED = 'ECONNREFUSED';
export const REFUSED = 'EREFUSED';

export { promises };

export default {
  resolve,
  resolve4,
  resolve6,
  lookup,
  promises,
  NODATA,
  NOTFOUND,
  NOTIMP,
  SERVFAIL,
  CONNREFUSED,
  REFUSED,
};
