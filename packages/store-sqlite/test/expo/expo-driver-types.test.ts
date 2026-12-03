import { drizzle } from 'drizzle-orm/expo-sqlite/driver';
import { describe, expectTypeOf, it } from 'vitest';
import { openExpoDatabase } from '../../src/expo';
import { nodeExpoSqlite } from '../support/node-expo-sqlite';

describe('expo driver types', () => {
  it('keeps the drizzle database typed', () => {
    const database = openExpoDatabase(nodeExpoSqlite(':memory:'));

    expectTypeOf(database.db).not.toBeAny();
    database.close();
  });

  it('rejects a client that is not shaped like expo-sqlite', () => {
    const misuse = (): unknown =>
      // @ts-expect-error drizzle must reject a client that is not shaped like expo-sqlite
      drizzle({});

    expectTypeOf(misuse).toBeFunction();
  });
});
