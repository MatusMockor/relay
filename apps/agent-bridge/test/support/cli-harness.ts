import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { FakeT3Server } from '@relay/agent-launch/testing';
import { onTestFinished } from 'vitest';
import type { ExitCode } from '../../src/cli/cli-context';
import { runCli } from '../../src/cli/run-cli';
import { systemClock } from '../../src/runtime/system-clock';
import { FakeDiscord } from '../discord/support/fake-discord';
import { APPLICATION_ID, OWNER_ID } from '../discord/support/interactions';
import { MemoryOutput } from './memory-output';
import { temporaryDirectory } from './temporary-directory';

export const BOT_TOKEN = 'fake-bot-token';
export const PAIRING_CODE = 'FAKE-PAIRING-CODE';

export interface CliRun {
  readonly stdout: MemoryOutput;
  readonly stderr: MemoryOutput;
  readonly signals: EventEmitter;
  readonly exitCode: Promise<ExitCode>;
}

export class CliHarness {
  private constructor(
    readonly discord: FakeDiscord,
    readonly t3: FakeT3Server,
    readonly dataDir: string,
  ) {}

  static async start(): Promise<CliHarness> {
    const dataDir = await temporaryDirectory();
    const t3 = await FakeT3Server.start();
    onTestFinished(() => t3.stop());
    const discord = new FakeDiscord();
    await discord.listen();
    onTestFinished(() => discord.close());
    return new CliHarness(discord, t3, dataDir);
  }

  get env(): Record<string, string> {
    return {
      DISCORD_APPLICATION_ID: APPLICATION_ID,
      DISCORD_OWNER_ID: OWNER_ID,
      DISCORD_BOT_TOKEN: BOT_TOKEN,
      T3_MCP_URL: this.t3.mcpUrl,
      AGENT_BRIDGE_DATA_DIR: this.dataDir,
    };
  }

  run(args: readonly string[], options: { env?: object; input?: string } = {}): CliRun {
    const stdin = new PassThrough();
    stdin.end(options.input ?? '');
    const stdout = new MemoryOutput();
    const stderr = new MemoryOutput();
    const signals = new EventEmitter();
    const exitCode = runCli(args, {
      env: { ...this.env, ...options.env },
      stdin,
      stdout,
      stderr,
      signals,
      clock: systemClock,
      discordApiUrl: this.discord.apiUrl,
    });
    return { stdout, stderr, signals, exitCode };
  }

  async signIn(...options: string[]): Promise<ExitCode> {
    this.t3.addPairingCode(PAIRING_CODE);
    return this.run(['t3-sign-in', ...options], { input: `${PAIRING_CODE}\n` }).exitCode;
  }
}
