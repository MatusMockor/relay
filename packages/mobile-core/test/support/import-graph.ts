import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { z } from 'zod';

export interface ImportGraph {
  readonly files: readonly string[];
  readonly bareSpecifiers: readonly string[];
  readonly unresolved: readonly string[];
}

const SPECIFIER = /\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g;
const TYPE_ONLY = /^\s*(?:import|export)\s+type\s/;
const SUFFIXES = ['', '.ts', '.tsx', '/index.ts'];
const WORKSPACE_SCOPE = '@relay/';

const ManifestSchema = z.object({
  name: z.string(),
  exports: z.record(z.string(), z.unknown()).optional(),
});

type Exports = ReadonlyMap<string, { dir: string; exports: Record<string, unknown> }>;

const workspaceExports = (workspaceRoot: string): Exports => {
  const packagesDir = join(workspaceRoot, 'packages');
  return new Map(
    readdirSync(packagesDir)
      .map((name) => join(packagesDir, name))
      .filter((dir) => existsSync(join(dir, 'package.json')))
      .map((dir) => {
        const raw: unknown = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
        const manifest = ManifestSchema.parse(raw);
        return [manifest.name, { dir, exports: manifest.exports ?? {} }] as const;
      }),
  );
};

const specifiersOf = (file: string): string[] =>
  readFileSync(file, 'utf8')
    .split(/;\s*\n/)
    .filter((statement) => !TYPE_ONLY.test(statement))
    .flatMap((statement) => [...statement.matchAll(SPECIFIER)])
    .map((match) => match[1] ?? match[2])
    .filter((specifier): specifier is string => specifier !== undefined);

const resolveFile = (base: string): string | null =>
  SUFFIXES.map((suffix) => `${base}${suffix}`).find(
    (candidate) => /\.tsx?$/.test(candidate) && existsSync(candidate),
  ) ?? null;

const resolveWorkspace = (packages: Exports, specifier: string): string | null => {
  const name = specifier.split('/').slice(0, 2).join('/');
  const found = packages.get(name);
  const target = found?.exports[`.${specifier.slice(name.length)}`];
  if (found === undefined || typeof target !== 'string') {
    return null;
  }
  return resolveFile(resolve(found.dir, target));
};

export const walkImportGraph = (entries: readonly string[], workspaceRoot: string): ImportGraph => {
  const packages = workspaceExports(workspaceRoot);
  const files = new Set<string>();
  const bare = new Set<string>();
  const unresolved: string[] = [];
  const pending = [...entries];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (files.has(file)) {
      continue;
    }
    files.add(file);
    for (const specifier of specifiersOf(file)) {
      const relative = specifier.startsWith('.');
      if (!relative) {
        bare.add(specifier);
      }
      if (!relative && !specifier.startsWith(WORKSPACE_SCOPE)) {
        continue;
      }
      const target = relative
        ? resolveFile(resolve(dirname(file), specifier))
        : resolveWorkspace(packages, specifier);
      if (target === null) {
        unresolved.push(`${file} -> ${specifier}`);
        continue;
      }
      pending.push(target);
    }
  }
  return { files: [...files], bareSpecifiers: [...bare].sort(), unresolved };
};
