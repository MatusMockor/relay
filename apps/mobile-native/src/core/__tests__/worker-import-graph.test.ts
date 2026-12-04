import { join, resolve } from 'node:path';
import { walkImportGraph } from '../../../test/support/import-graph';

const APP_ROOT = resolve(__dirname, '../../..');
const WORKSPACE_ROOT = resolve(APP_ROOT, '../..');
const WORKER_ENTRY = join(APP_ROOT, 'src/core/worker-entry.ts');

const isForbiddenOnWorker = (specifier: string): boolean =>
  specifier.startsWith('@op-engineering/op-sqlite') ||
  specifier === 'react-native' ||
  specifier.startsWith('react-native/') ||
  specifier === 'react-native-tcp-socket' ||
  specifier === 'expo' ||
  specifier.startsWith('expo-') ||
  specifier.startsWith('expo/');

describe('worker entry import graph', () => {
  const graph = walkImportGraph(WORKER_ENTRY, WORKSPACE_ROOT);

  it('reaches the core through workspace packages', () => {
    expect(graph.unresolved).toEqual([]);
    expect(
      graph.files.some((file) => file.endsWith('mobile-core/src/core/start-core-host.ts')),
    ).toBe(true);
    expect(graph.bareSpecifiers).toContain('react-native-worklets');
  });

  it('never loads native-module packages on the worker runtime', () => {
    expect(graph.bareSpecifiers.filter(isForbiddenOnWorker)).toEqual([]);
  });

  it('does not reach the in-process database', () => {
    expect(graph.files.some((file) => file.endsWith('open-in-process-database.ts'))).toBe(false);
  });
});
