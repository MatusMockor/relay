import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { T3Session } from '@relay/agent-launch';
import { expect, onTestFinished, vi } from 'vitest';
import { encodeServiceCommand, type ServiceSettings } from '../../../src/service';
import { FakeDiscord } from '../../discord/support/fake-discord';
import { APPLICATION_ID, OWNER_ID } from '../../discord/support/interactions';
import { MemoryOutput } from '../../support/memory-output';
import { temporaryDirectory } from '../../support/temporary-directory';

const PACKAGE_DIR = fileURLToPath(new URL('../../..', import.meta.url));
const READY_WITHIN_MS = 10_000;

export const SERVICE_TOKEN = 'fake.service-token_value';

export class ServiceBench {
  readonly output = new MemoryOutput();

  private constructor(
    readonly discord: FakeDiscord,
    readonly root: string,
  ) {}

  static async start(): Promise<ServiceBench> {
    const discord = new FakeDiscord();
    await discord.listen();
    onTestFinished(() => discord.close());
    return new ServiceBench(discord, await temporaryDirectory());
  }

  get sharedDir(): string {
    return join(this.root, 'shared');
  }

  settings(overrides: Partial<ServiceSettings> = {}): ServiceSettings {
    return {
      applicationId: APPLICATION_ID,
      ownerId: OWNER_ID,
      botToken: SERVICE_TOKEN,
      t3McpUrl: 'http://127.0.0.1:1/mcp',
      dataDir: join(this.root, 'data'),
      sharedDir: this.sharedDir,
      lockedDirs: [],
      migrationsFolder: join(PACKAGE_DIR, 'drizzle'),
      replyStyle: null,
      discordApiUrl: this.discord.apiUrl,
      ...overrides,
    };
  }

  spawn(): ChildProcess {
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/service/main.ts'], {
      cwd: PACKAGE_DIR,
      env: { ...process.env, TSX_DISABLE_CACHE: '1' },
    });
    child.stdout.pipe(this.output, { end: false });
    child.stderr.pipe(this.output, { end: false });
    onTestFinished(() => {
      child.kill('SIGKILL');
    });
    return child;
  }

  run(settings = this.settings(), t3Session: T3Session | null = null): ChildProcess {
    const child = this.spawn();
    child.stdin?.write(encodeServiceCommand({ type: 'start', settings, t3Session }));
    return child;
  }

  async ready(count = 1): Promise<void> {
    await vi.waitFor(
      () => {
        expect(this.output.text.split('"event":"gateway-ready"')).toHaveLength(count + 1);
      },
      { timeout: READY_WITHIN_MS },
    );
  }
}

export const exitOf = async (child: ChildProcess): Promise<unknown[]> => once(child, 'exit');
