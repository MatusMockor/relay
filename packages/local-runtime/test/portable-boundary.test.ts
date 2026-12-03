import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { boundaryConfig } from '@relay/config/eslint';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const packageRoot = resolve(import.meta.dirname, '..');

describe('portable import boundary', () => {
  it('rejects Node built-in imports in package sources', async () => {
    const code = await readFile(join(import.meta.dirname, 'fixtures/node-import.ts'), 'utf8');
    const eslint = new ESLint({
      cwd: packageRoot,
      overrideConfigFile: true,
      overrideConfig: boundaryConfig('portable'),
    });

    const [result] = await eslint.lintText(code, {
      filePath: join(packageRoot, 'src/node-import.ts'),
    });

    expect(result?.messages.map((message) => message.ruleId)).toEqual(['no-restricted-imports']);
  });
});
