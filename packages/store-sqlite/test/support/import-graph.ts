import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export interface ImportGraph {
  readonly files: readonly string[];
  readonly bareSpecifiers: readonly string[];
  readonly unresolved: readonly string[];
}

const SPECIFIER = /\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g;
const CANDIDATE_SUFFIXES = ['', '.ts', '/index.ts'];

const specifiersOf = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(SPECIFIER)]
    .map((match) => match[1] ?? match[2])
    .filter((specifier): specifier is string => specifier !== undefined);

const resolveRelative = (from: string, specifier: string): string | null => {
  const base = resolve(dirname(from), specifier);
  const found = CANDIDATE_SUFFIXES.map((suffix) => `${base}${suffix}`).find(
    (candidate) => candidate.endsWith('.ts') && existsSync(candidate),
  );
  return found ?? null;
};

export const walkImportGraph = (entry: string): ImportGraph => {
  const files = new Set<string>();
  const bare = new Set<string>();
  const unresolved: string[] = [];
  const pending = [entry];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (files.has(file)) {
      continue;
    }
    files.add(file);
    for (const specifier of specifiersOf(file)) {
      if (!specifier.startsWith('.')) {
        bare.add(specifier);
        continue;
      }
      const target = resolveRelative(file, specifier);
      if (target === null) {
        unresolved.push(`${file} -> ${specifier}`);
        continue;
      }
      pending.push(target);
    }
  }
  return { files: [...files], bareSpecifiers: [...bare].sort(), unresolved };
};
