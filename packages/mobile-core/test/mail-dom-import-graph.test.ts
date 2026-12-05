import { readdirSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { walkImportGraph } from './support/import-graph';

const PACKAGE_ROOT = resolve(import.meta.dirname, '..');
const WORKSPACE_ROOT = resolve(PACKAGE_ROOT, '../..');
const MAIL_DIR = join(PACKAGE_ROOT, 'src/mail');

const NODE_BUILTINS: ReadonlySet<string> = new Set(builtinModules);

const isNodeBuiltin = (specifier: string): boolean =>
  specifier.startsWith('node:') || NODE_BUILTINS.has(specifier.split('/')[0] ?? specifier);

const isNodeOnly = (specifier: string): boolean =>
  isNodeBuiltin(specifier) || specifier === 'jsdom' || specifier.startsWith('jsdom/');

describe('worker mail page import graph', () => {
  const entries = readdirSync(MAIL_DIR).map((name) => join(MAIL_DIR, name));
  const graph = walkImportGraph(entries, WORKSPACE_ROOT);

  it('reaches the shared mail sanitizer', () => {
    expect(entries.some((entry) => entry.endsWith('mail-page-service.ts'))).toBe(true);
    expect(graph.unresolved).toEqual([]);
    expect(
      graph.files.some((file) => file.endsWith('client/src/mail-html/safe-mail-html.ts')),
    ).toBe(true);
  });

  it('recognizes prefixed and unprefixed Node built-ins', () => {
    expect(['node:fs', 'fs', 'path', 'fs/promises', 'stream', 'jsdom'].filter(isNodeOnly)).toEqual([
      'node:fs',
      'fs',
      'path',
      'fs/promises',
      'stream',
      'jsdom',
    ]);
    expect(['linkedom', '@relay/client/mail-page', 'zod'].filter(isNodeOnly)).toEqual([]);
  });

  it('imports no jsdom and no Node built-ins', () => {
    expect(graph.bareSpecifiers.filter(isNodeOnly)).toEqual([]);
  });
});
