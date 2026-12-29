import { EventEmitter } from 'node:events';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { PassThrough } from 'node:stream';
import { parseEnv } from 'node:util';
import { FakeT3Server } from '@relay/agent-launch/testing';
import { expect, onTestFinished } from 'vitest';
import type { ExitCode } from '../../../src/cli/cli-context';
import { runCli } from '../../../src/cli/run-cli';
import type { SecretInput } from '../../../src/cli/read-secret';
import { systemClock } from '../../../src/runtime/system-clock';
import { FakeDiscord } from '../../discord/support/fake-discord';
import { MemoryOutput } from '../../support/memory-output';
import { temporaryDirectory } from '../../support/temporary-directory';
import { applicationResponse } from './application-fixture';
import { ScriptedTerminal } from './scripted-terminal';

export const TOKEN = 'fake.first-token_value';
export const OTHER_TOKEN = 'fake.second-token_value';
export const PAIRING_CODE = 'FAKE-PAIRING-CODE';

const SECRETS = [TOKEN, OTHER_TOKEN, PAIRING_CODE];

export interface FinishedSetup {
  readonly exitCode: ExitCode;
  readonly text: string;
}

export interface SavedToken {
  readonly name: string;
  readonly path: string;
  readonly content: string;
}

export interface RunningSetup {
  readonly terminal: ScriptedTerminal;
  readonly signals: EventEmitter;
  readonly finish: () => Promise<FinishedSetup>;
}

export class SetupHarness {
  application = applicationResponse();

  private constructor(
    readonly home: string,
    readonly discord: FakeDiscord,
    readonly t3: FakeT3Server,
  ) {
    discord.override = ({ path }) =>
      path === '/applications/@me' ? { status: 200, body: this.application } : null;
  }

  static async start(): Promise<SetupHarness> {
    const t3 = await FakeT3Server.start();
    onTestFinished(() => t3.stop());
    const discord = new FakeDiscord();
    await discord.listen();
    onTestFinished(() => discord.close());
    return new SetupHarness(await temporaryDirectory(), discord, t3);
  }

  get configDir(): string {
    return join(this.home, '.config', 'agent-bridge');
  }

  get envFile(): string {
    return join(this.configDir, 'env');
  }

  get tokenFile(): string {
    return join(this.configDir, 'discord-token');
  }

  get dataDir(): string {
    return join(this.home, '.local', 'share', 'agent-bridge');
  }

  open(args: readonly string[] = [], env: Readonly<Record<string, string>> = {}): RunningSetup {
    const terminal = new ScriptedTerminal();
    const { exitCode, stderr, signals } = this.run(args, env, terminal.input, terminal.output);
    const finish = async (): Promise<FinishedSetup> =>
      this.finished(await exitCode, terminal.text + stderr.text);
    return { terminal, signals, finish };
  }

  async pipe(
    args: readonly string[],
    input = '',
    env: Readonly<Record<string, string>> = {},
  ): Promise<FinishedSetup> {
    const stdin = new PassThrough();
    stdin.end(input);
    const stdout = new MemoryOutput();
    const { exitCode, stderr } = this.run(args, env, stdin, stdout);
    return this.finished(await exitCode, stdout.text + stderr.text);
  }

  async configure(lines: readonly string[], token: string | null = null): Promise<void> {
    await mkdir(this.configDir, { recursive: true, mode: 0o700 });
    await writeFile(this.envFile, `${lines.join('\n')}\n`, { mode: 0o600 });
    if (token !== null) {
      await writeFile(this.tokenFile, `${token}\n`, { mode: 0o600 });
    }
  }

  async privateFile(name: string, content: string, mode = 0o600): Promise<string> {
    const path = join(this.home, name);
    await writeFile(path, content, { mode });
    return path;
  }

  async configuration(): Promise<Record<string, string>> {
    const names = await readdir(this.configDir).catch(() => []);
    const entries = names.map(
      async (name) => [name, await readFile(join(this.configDir, name), 'utf8')] as const,
    );
    return Object.fromEntries(await Promise.all(entries));
  }

  async savedToken(): Promise<SavedToken> {
    const { DISCORD_BOT_TOKEN_FILE: path = '' } = parseEnv(await readFile(this.envFile, 'utf8'));
    expect(path).toContain(this.configDir);
    return { name: basename(path), path, content: await readFile(path, 'utf8') };
  }

  async modes(...paths: readonly string[]): Promise<number[]> {
    return Promise.all(paths.map(async (path) => (await stat(path)).mode & 0o777));
  }

  private finished(exitCode: ExitCode, text: string): FinishedSetup {
    for (const secret of SECRETS) {
      expect(text).not.toContain(secret);
    }
    return { exitCode, text };
  }

  private run(
    args: readonly string[],
    env: Readonly<Record<string, string>>,
    stdin: SecretInput,
    stdout: MemoryOutput,
  ): { exitCode: Promise<ExitCode>; stderr: MemoryOutput; signals: EventEmitter } {
    const stderr = new MemoryOutput();
    const signals = new EventEmitter();
    const exitCode = runCli(['setup', ...args], {
      env: { HOME: this.home, AGENT_BRIDGE_ENV_FILE: this.envFile, ...env },
      stdin,
      stdout,
      stderr,
      signals,
      clock: systemClock,
      discordApiUrl: this.discord.apiUrl,
    });
    return { exitCode, stderr, signals };
  }
}
