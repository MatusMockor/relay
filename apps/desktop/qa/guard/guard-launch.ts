import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import ts from 'typescript';
import type { LaunchOptions } from '../app/launch-app';
import { qaPaths } from '../config/qa-paths';
import { GUARD_ENV, type GuardConfig } from './guard-contract';

const SOURCE = resolve(qaPaths.qaDir, 'guard', 'main-process-guard.ts');
const BLOCK_CHROMIUM = 'MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1';

export const guardLaunch = async (
  directory: string,
  config: GuardConfig,
): Promise<Pick<LaunchOptions, 'args' | 'env'>> => {
  const { outputText } = ts.transpileModule(await readFile(SOURCE, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2023,
      esModuleInterop: true,
    },
  });
  const file = join(directory, 'main-process-guard.cjs');
  await writeFile(file, outputText);
  return {
    args: ['-r', file, `--host-resolver-rules=${BLOCK_CHROMIUM}`],
    env: { [GUARD_ENV]: JSON.stringify(config) },
  };
};
