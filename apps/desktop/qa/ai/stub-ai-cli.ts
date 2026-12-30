import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { z } from 'zod';
import { pathWithoutAiClis } from '../app/app-environment';

export const STUB_ANSWER = 'Toto je odpoveď skúšobnej AI na označený text.';

export const STUB_REPLIES = [
  { label: 'Áno, súhlasím', body: 'Áno, súhlasím s tým.' },
  { label: 'Ozvem sa neskôr', body: 'Pozriem sa na to a ozvem sa neskôr.' },
  { label: 'Teraz nie', body: 'Teraz to, žiaľ, nestihnem.' },
] as const;

const ZOD = createRequire(import.meta.url).resolve('zod');

const CLAUDE = String.raw`
const fs = process.getBuiltinModule('node:fs');
const { z } = require(${JSON.stringify(ZOD)});
const ControlRequestSchema = z.object({
  type: z.literal('control_request'),
  request_id: z.string().min(1),
  request: z.object({ subtype: z.literal('initialize') }),
});
const self = process.argv[1];
const args = process.argv.slice(2);
const print = (value) => process.stdout.write(JSON.stringify(value) + '\n');
if (args[0] === '--version') {
  process.stdout.write('2.1.0 (Claude Code)\n');
  process.exit(0);
}
if (args[0] === 'auth') {
  print({ loggedIn: true, authMethod: 'claude.ai' });
  process.exit(0);
}
if (args[args.indexOf('--input-format') + 1] === 'stream-json') {
  process.stdin.once('data', (line) => {
    const { request_id } = ControlRequestSchema.parse(JSON.parse(String(line)));
    const models = [{ value: 'default', resolvedModel: 'claude-qa', displayName: 'QA model' }];
    print({ type: 'control_response', response: { subtype: 'success', request_id, response: { models } } });
  });
  return;
}
const stdin = fs.readFileSync(0, 'utf8');
fs.appendFileSync(self + '.calls.jsonl', JSON.stringify({ stdin }) + '\n');
const wantsReplies = stdin.includes('"suggestions"') && stdin.includes('"label"');
const answer = { text: ${JSON.stringify(STUB_ANSWER)}, threadIds: [] };
const replies = { suggestions: ${JSON.stringify(STUB_REPLIES)} };
const result = JSON.stringify(wantsReplies ? replies : answer);
print({ type: 'system', subtype: 'init', session_id: 'qa', tools: [], mcp_servers: [] });
print({ type: 'result', subtype: 'success', is_error: false, result, session_id: 'qa' });
`;

const CODEX = 'process.exit(1);\n';

const CallSchema = z.object({ stdin: z.string() });

export interface StubAiCli {
  readonly path: string;
  prompts(): Promise<readonly string[]>;
  dispose(): Promise<void>;
}

const install = async (file: string, script: string): Promise<void> => {
  await writeFile(file, `#!${process.execPath}\n${script}`);
  await chmod(file, 0o755);
};

export const installStubAiCli = async (): Promise<StubAiCli> => {
  const dir = await mkdtemp(join(tmpdir(), 'relay-qa-ai-'));
  const claude = join(dir, 'claude');
  await Promise.all([install(claude, CLAUDE), install(join(dir, 'codex'), CODEX)]);
  return {
    path: [dir, pathWithoutAiClis(process.env.PATH ?? '')].join(delimiter),
    prompts: async () => {
      const calls = await readFile(`${claude}.calls.jsonl`, 'utf8').catch(() => '');
      return calls
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => CallSchema.parse(JSON.parse(line)).stdin);
    },
    dispose: () => rm(dir, { recursive: true, force: true }),
  };
};
