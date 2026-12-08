import { join, resolve } from 'node:path';
import { walkImportGraph } from '../../../test/support/import-graph';

const APP_ROOT = resolve(__dirname, '../../..');
const WORKSPACE_ROOT = resolve(APP_ROOT, '../..');
const WORKER_ENTRY = join(APP_ROOT, 'src/core/worker-entry.ts');
const APP_ENTRY = join(APP_ROOT, 'index.ts');
const GOOGLE_APP_SIDE = [
  'src/platform/expo-auth-browser.ts',
  'src/platform/native-token-endpoint.ts',
  'modules/relay-worker-glue/token-post.ts',
];

const isForbiddenOnWorker = (specifier: string): boolean =>
  specifier.startsWith('@op-engineering/op-sqlite') ||
  specifier === 'react-native' ||
  specifier.startsWith('react-native/') ||
  specifier === 'react-native-tcp-socket' ||
  specifier === 'expo' ||
  specifier.startsWith('expo-') ||
  specifier.startsWith('expo/');

const isUiRuntimeOnly = (specifier: string): boolean =>
  specifier.startsWith('react-native-reanimated') ||
  specifier.startsWith('react-native-gesture-handler');

describe('worker entry import graph', () => {
  const graph = walkImportGraph(WORKER_ENTRY, WORKSPACE_ROOT);

  it('reaches the core through workspace packages', () => {
    expect(graph.unresolved).toEqual([]);
    expect(
      graph.files.some((file) => file.endsWith('mobile-core/src/core/start-core-host.ts')),
    ).toBe(true);
    expect(graph.bareSpecifiers).toContain('react-native-worklets');
    expect(graph.bareSpecifiers).toContain('linkedom/worker');
    expect(
      graph.files.some((file) => file.endsWith('mobile-core/src/mail/mail-page-service.ts')),
    ).toBe(true);
  });

  it('reaches the native attachment files without React Native or Expo', () => {
    const files = graph.files.find((file) => file.endsWith('src/core/native-attachment-files.ts'));
    expect(files).toBeDefined();
    const own = walkImportGraph(files ?? WORKER_ENTRY, WORKSPACE_ROOT);
    expect(own.bareSpecifiers.filter(isForbiddenOnWorker)).toEqual([]);
    expect(own.bareSpecifiers.filter((specifier) => specifier.startsWith('react'))).toEqual([]);
  });

  it('never loads native-module packages on the worker runtime', () => {
    expect(graph.bareSpecifiers.filter(isForbiddenOnWorker)).toEqual([]);
  });

  it('never loads React on the worker runtime', () => {
    expect(
      graph.bareSpecifiers.filter(
        (specifier) => specifier === 'react' || specifier.startsWith('react/'),
      ),
    ).toEqual([]);
  });

  it('never loads the gesture or animation runtime on the worker', () => {
    expect(graph.bareSpecifiers.filter(isUiRuntimeOnly)).toEqual([]);
  });

  it('does not reach the in-process database', () => {
    expect(graph.files.some((file) => file.endsWith('open-in-process-database.ts'))).toBe(false);
  });

  it('keeps the Google sheet and the token glue off the worker', () => {
    expect(graph.files.filter((file) => GOOGLE_APP_SIDE.some((end) => file.endsWith(end)))).toEqual(
      [],
    );
    expect(graph.bareSpecifiers).not.toContain('expo-web-browser');
  });
});

describe('React Native runtime import graph', () => {
  const graph = walkImportGraph(APP_ENTRY, WORKSPACE_ROOT);

  it('reaches the worker transport', () => {
    expect(graph.files.some((file) => file.endsWith('src/core/start-worker-core.ts'))).toBe(true);
  });

  it('reaches the Google sheet and the token glue', () => {
    GOOGLE_APP_SIDE.forEach((end) => {
      expect(graph.files.some((file) => file.endsWith(end))).toBe(true);
    });
    expect(graph.bareSpecifiers).toContain('expo-web-browser');
  });

  it('loads the gesture and animation runtime on the React Native runtime', () => {
    expect(graph.bareSpecifiers).toContain('react-native-gesture-handler');
    expect(graph.bareSpecifiers).toContain('react-native-reanimated');
  });

  it('loads op-sqlite only when the in-process transport is chosen', () => {
    expect(
      graph.bareSpecifiers.filter((specifier) => specifier.startsWith('@op-engineering/op-sqlite')),
    ).toEqual([]);
    expect(graph.files.some((file) => file.endsWith('start-in-process-core.ts'))).toBe(false);
    expect(graph.files.some((file) => file.endsWith('open-in-process-database.ts'))).toBe(false);
  });
});
