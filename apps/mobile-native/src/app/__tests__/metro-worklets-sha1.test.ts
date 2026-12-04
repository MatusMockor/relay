/**
 * @jest-environment node
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { z } from 'zod';

type GetOrComputeSha1 = (this: unknown, path: string) => Promise<{ sha1: string }>;

const DependencyGraphSchema = z.object({
  default: z.custom<{ prototype: { getOrComputeSha1: GetOrComputeSha1 } }>(
    (value) =>
      typeof value === 'function' &&
      typeof Reflect.get(Reflect.get(value, 'prototype') as object, 'getOrComputeSha1') ===
        'function',
  ),
});

const packageDirFrom = (name: string, from: string): string =>
  dirname(require.resolve(`${name}/package.json`, { paths: [from] }));

const expoCliMetro = (): string => {
  const expo = packageDirFrom('expo', __dirname);
  const cli = packageDirFrom('@expo/cli', expo);
  const expoMetro = packageDirFrom('@expo/metro', cli);
  return packageDirFrom('metro', expoMetro);
};

const getOrComputeSha1 = (): GetOrComputeSha1 =>
  DependencyGraphSchema.parse(
    jest.requireActual(join(expoCliMetro(), 'src/node-haste/DependencyGraph.js')),
  ).default.prototype.getOrComputeSha1;

const graphWithoutTheFile = { _fileSystem: { getOrComputeSha1: () => Promise.resolve(null) } };

describe('metro patch for generated worklet files', () => {
  const root = mkdtempSync(join(tmpdir(), 'relay-worklets-sha1-'));

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const writeFile = (relativePath: string, content: string): string => {
    const path = join(root, relativePath);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    return path;
  };

  it('hashes a worklet file generated after the file map was built', async () => {
    const path = writeFile('react-native-worklets/.worklets/123.js', 'export default 1;');

    const result = await getOrComputeSha1().call(graphWithoutTheFile, path);

    expect(result.sha1).toBe(createHash('sha1').update('export default 1;').digest('hex'));
  });

  it('still refuses other files missing from the file map', async () => {
    const path = writeFile('src/unwatched.js', 'export default 2;');

    await expect(getOrComputeSha1().call(graphWithoutTheFile, path)).rejects.toThrow(
      /Failed to get the SHA-1/,
    );
  });
});
