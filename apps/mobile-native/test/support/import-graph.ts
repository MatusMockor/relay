import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { z } from 'zod';

export interface ImportGraph {
  readonly files: readonly string[];
  readonly bareSpecifiers: readonly string[];
  readonly unresolved: readonly string[];
}

const SPECIFIER = /\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g;
const TYPE_ONLY_IMPORT = /^\s*(?:import|export)\s+type\s/;
const CANDIDATE_SUFFIXES = ['', '.ts', '.tsx', '/index.ts'];
const WORKSPACE_SCOPE = '@relay/';

const PackageJsonSchema = z.object({
  name: z.string(),
  exports: z.record(z.string(), z.unknown()).optional(),
});

interface WorkspacePackage {
  readonly dir: string;
  readonly exports: Record<string, unknown>;
}

const workspacePackages = (workspaceRoot: string): Map<string, WorkspacePackage> => {
  const packagesDir = join(workspaceRoot, 'packages');
  const entries = readdirSync(packagesDir, { withFileTypes: true }).filter((entry) =>
    existsSync(join(packagesDir, entry.name, 'package.json')),
  );
  return new Map(
    entries.map((entry) => {
      const dir = join(packagesDir, entry.name);
      const manifest = PackageJsonSchema.parse(
        JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')),
      );
      return [manifest.name, { dir, exports: manifest.exports ?? {} }] as const;
    }),
  );
};

const runtimeSpecifiersOf = (file: string): string[] =>
  readFileSync(file, 'utf8')
    .split(/;\s*\n/)
    .filter((statement) => !TYPE_ONLY_IMPORT.test(statement))
    .flatMap((statement) => [...statement.matchAll(SPECIFIER)])
    .map((match) => match[1] ?? match[2])
    .filter((specifier): specifier is string => specifier !== undefined);

const resolveFile = (base: string): string | null =>
  CANDIDATE_SUFFIXES.map((suffix) => `${base}${suffix}`).find(
    (candidate) => /\.tsx?$/.test(candidate) && existsSync(candidate),
  ) ?? null;

const packageNameOf = (specifier: string): string => specifier.split('/').slice(0, 2).join('/');

const resolveWorkspace = (
  packages: Map<string, WorkspacePackage>,
  specifier: string,
): string | null => {
  const name = packageNameOf(specifier);
  const found = packages.get(name);
  if (found === undefined) {
    return null;
  }
  const target = found.exports[`.${specifier.slice(name.length)}`];
  if (typeof target !== 'string') {
    return null;
  }
  return resolveFile(resolve(found.dir, target));
};

export const walkImportGraph = (entry: string, workspaceRoot: string): ImportGraph => {
  const packages = workspacePackages(workspaceRoot);
  const files = new Set<string>();
  const bare = new Set<string>();
  const unresolved: string[] = [];
  const pending = [entry];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (files.has(file)) {
      continue;
    }
    files.add(file);
    for (const specifier of runtimeSpecifiersOf(file)) {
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
