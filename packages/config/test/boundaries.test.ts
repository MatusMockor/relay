import { ESLint, type Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { boundaryConfig } from '../eslint/boundaries.js';
import { codeStyleRules } from '../eslint/index.js';

const lint = async (config: Linter.Config[], code: string, filePath: string) => {
  const eslint = new ESLint({
    cwd: import.meta.dirname,
    overrideConfigFile: true,
    overrideConfig: [
      { files: ['**/*.ts'], languageOptions: { parser: tseslint.parser } },
      ...config,
    ],
  });
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages.map((message) => message.message) ?? [];
};

describe('import boundaries', () => {
  it('lets @relay/shared import only zod and relative files', async () => {
    const config = boundaryConfig('shared');
    const allowed = "import { z } from 'zod';\nimport { a } from './a';\n";
    expect(await lint(config, allowed, 'src/x.ts')).toEqual([]);
    const messages = await lint(config, "import { readFile } from 'node:fs';\n", 'src/x.ts');
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('@relay/shared may import only zod.');
  });

  it('lets @relay/engine import only @relay/shared', async () => {
    const config = boundaryConfig('engine');
    const allowed = "import type { User } from '@relay/shared/domain';\n";
    expect(await lint(config, allowed, 'src/x.ts')).toEqual([]);
    expect(await lint(config, "import Database from 'better-sqlite3';\n", 'src/x.ts')).toHaveLength(
      1,
    );
    expect(await lint(config, "import { x } from '@relay/mail-core';\n", 'src/x.ts')).toHaveLength(
      1,
    );
  });

  it('forbids packages from importing apps', async () => {
    const config = boundaryConfig('package');
    expect(await lint(config, "import { x } from '@relay/server';\n", 'src/x.ts')).toHaveLength(1);
    expect(
      await lint(config, "import { x } from '@relay/mobile-native';\n", 'src/x.ts'),
    ).toHaveLength(1);
    expect(
      await lint(config, "import { x } from '@relay/agent-bridge';\n", 'src/x.ts'),
    ).toHaveLength(1);
    const relative = "import { x } from '../../../apps/desktop/src/main';\n";
    expect(await lint(config, relative, 'src/x.ts')).toHaveLength(1);
    expect(await lint(config, "import { x } from '@relay/engine';\n", 'src/x.ts')).toEqual([]);
  });

  it('forbids portable packages from importing Node, Electron and Node-only packages', async () => {
    const config = boundaryConfig('portable');
    const forbidden = [
      "import { readFile } from 'node:fs';\n",
      "import { app } from 'electron';\n",
      "import Database from 'better-sqlite3';\n",
      "import { x } from '@relay/ai';\n",
      "import { x } from '@relay/mcp-mail/server';\n",
      "import { x } from '@relay/task-systems';\n",
      "import { x } from '@relay/calendar';\n",
      "import { x } from '@relay/agent-launch';\n",
      "import { x } from '@relay/slack-core';\n",
      "import { x } from '@relay/agent-overview';\n",
      "import { x } from '@relay/discord-bridge';\n",
      "import { x } from '@relay/agent-bridge';\n",
      "import { x } from '@relay/desktop';\n",
    ];
    for (const code of forbidden) {
      expect(await lint(config, code, 'src/x.ts')).toHaveLength(1);
    }
    const allowed = "import { x } from '@relay/engine';\nimport { y } from '@relay/mail-core';\n";
    expect(await lint(config, allowed, 'src/x.ts')).toEqual([]);
  });

  it('forbids portable packages from importing React Native and Expo', async () => {
    const config = boundaryConfig('portable');
    const forbidden = [
      "import { AppState } from 'react-native';\n",
      "import { x } from 'react-native/Libraries/x';\n",
      "import TcpSocket from 'react-native-tcp-socket';\n",
      "import Constants from 'expo-constants';\n",
      "import { x } from 'expo';\n",
      "import { x } from '@expo/config';\n",
    ];
    for (const code of forbidden) {
      const messages = await lint(config, code, 'src/x.ts');
      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain('Portable packages must not import React Native or Expo.');
    }
    const allowed =
      "import { x } from '@relay/react-native-node/sockets';\nimport { y } from '@relay/store-sqlite/expo';\n";
    expect(await lint(config, allowed, 'src/x.ts')).toEqual([]);
  });

  it('forbids portable packages from importing bare Node built-ins', async () => {
    const config = boundaryConfig('portable');
    const forbidden = [
      "import { readFile } from 'fs';\n",
      "import { readFile } from 'fs/promises';\n",
      "import { randomUUID } from 'crypto';\n",
      "import { EventEmitter } from 'events';\n",
    ];
    for (const code of forbidden) {
      const messages = await lint(config, code, 'src/x.ts');
      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain('Portable packages must not import Node built-ins.');
    }
    const allowed = [
      "import { x } from '@relay/engine';\n",
      "import { z } from 'zod';\n",
      "import { y } from 'fsevents-like';\n",
    ];
    for (const code of allowed) {
      expect(await lint(config, code, 'src/x.ts')).toEqual([]);
    }
  });

  it('does not restrict test files', async () => {
    const config = boundaryConfig('shared');
    expect(await lint(config, "import { it } from 'vitest';\n", 'src/x.test.ts')).toEqual([]);
  });
});

describe('code style rules', () => {
  const config: Linter.Config[] = [
    {
      rules: {
        'no-else-return': codeStyleRules['no-else-return'],
        'no-restricted-syntax': codeStyleRules['no-restricted-syntax'],
      },
    },
  ];

  it('rejects else branches', async () => {
    const code = [
      'export function f(a: boolean) {',
      '  if (a) {',
      '    console.log(1);',
      '  } else {',
      '    console.log(2);',
      '  }',
      '}',
      '',
    ].join('\n');
    expect(await lint(config, code, 'src/x.ts')).toEqual([
      'Do not use else / else if. Use guard clauses and early returns.',
    ]);
  });

  it('accepts guard clauses', async () => {
    const code =
      'export function f(a: boolean) {\n  if (a) {\n    return 1;\n  }\n  return 2;\n}\n';
    expect(await lint(config, code, 'src/x.ts')).toEqual([]);
  });
});
