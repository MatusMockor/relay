import { drizzle } from 'drizzle-orm/expo-sqlite/driver';
import { describe, expectTypeOf, it } from 'vitest';
import type { SqliteRunResult } from '../../src/database/sqlite-database';
import type { ExpoSqliteLike } from '../../src/expo';

type ExpoDriverDatabase = ReturnType<typeof drizzle>;

describe('expo driver types', () => {
  it('types the drizzle driver client as the expo sqlite shape', () => {
    expectTypeOf<ExpoDriverDatabase['$client']>().not.toBeAny();
    expectTypeOf<ExpoDriverDatabase['$client']>().toEqualTypeOf<ExpoSqliteLike>();
  });

  it('types the drizzle driver run result', () => {
    expectTypeOf<ReturnType<ExpoDriverDatabase['run']>>().not.toBeAny();
    expectTypeOf<ReturnType<ExpoDriverDatabase['run']>>().toExtend<SqliteRunResult>();
  });

  it('rejects a client that is not shaped like expo-sqlite', () => {
    const misuse = (): unknown =>
      // @ts-expect-error drizzle must reject a client that is not shaped like expo-sqlite
      drizzle({});

    expectTypeOf(misuse).toBeFunction();
  });
});
