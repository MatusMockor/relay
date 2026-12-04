import { isBuiltin } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { walkImportGraph } from '../support/import-graph';

const OP_SQLITE_ENTRY = fileURLToPath(new URL('../../src/op-sqlite/index.ts', import.meta.url));

const isForbidden = (specifier: string): boolean =>
  isBuiltin(specifier) || specifier.split('/').includes('better-sqlite3');

describe('@relay/store-sqlite/op-sqlite', () => {
  it('has no node-only imports', () => {
    const graph = walkImportGraph(OP_SQLITE_ENTRY);

    expect(graph.unresolved).toEqual([]);
    expect(graph.files.some((file) => file.endsWith('expo/open-expo-database.ts'))).toBe(true);
    expect(graph.bareSpecifiers.filter(isForbidden)).toEqual([]);
  });

  it('flags built-ins with and without the node: prefix', () => {
    expect(
      ['crypto', 'node:fs', 'async_hooks', 'better-sqlite3', 'zod'].filter(isForbidden),
    ).toEqual(['crypto', 'node:fs', 'async_hooks', 'better-sqlite3']);
  });
});
