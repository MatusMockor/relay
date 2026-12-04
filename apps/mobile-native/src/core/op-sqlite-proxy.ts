import type { OpSqliteDatabaseLike } from '@relay/store-sqlite/op-sqlite';
import { z } from 'zod';

export interface OpSqliteProxy {
  open(options: { name: string }): OpSqliteDatabaseLike;
}

const PROXY_GLOBAL = '__OPSQLiteProxy';

const isFunction = (value: unknown): value is (...args: never[]) => unknown =>
  typeof value === 'function';

const hasFunctions =
  (names: readonly string[]) =>
  (value: unknown): boolean =>
    (typeof value === 'object' || typeof value === 'function') &&
    value !== null &&
    names.every((name) => isFunction(Reflect.get(value, name)));

const ProxySchema = z.custom<{ open: (options: { name: string }) => unknown }>(
  hasFunctions(['open']),
);
const HandleSchema = z.custom<OpSqliteDatabaseLike>(
  hasFunctions(['executeSync', 'executeRawSync', 'inTransaction', 'close']),
);

const pinnedHandles: OpSqliteDatabaseLike[] = [];

const asHandle = (opened: unknown): OpSqliteDatabaseLike => {
  const parsed = HandleSchema.safeParse(opened);
  if (!parsed.success) {
    throw new TypeError('op-sqlite opened a database handle with an unexpected shape');
  }
  pinnedHandles.push(parsed.data);
  return parsed.data;
};

export const toOpSqliteProxy = (candidate: unknown): OpSqliteProxy | null => {
  const parsed = ProxySchema.safeParse(candidate);
  if (!parsed.success) {
    return null;
  }
  const proxy = parsed.data;
  return {
    open: (options) => asHandle(Reflect.apply(proxy.open, proxy, [options])),
  };
};

export const readOpSqliteProxy = (target: object = globalThis): OpSqliteProxy | null =>
  toOpSqliteProxy(Reflect.get(target, PROXY_GLOBAL));
