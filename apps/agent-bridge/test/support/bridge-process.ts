import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MemoryOutput } from '@relay/discord-bridge/testing';
import { onTestFinished } from 'vitest';
import { copyCheckout } from './checkout-copy';
import { type FolderState, stateOf } from './folder-state';

export interface BridgeProcess {
  readonly child: ChildProcess;
  readonly output: MemoryOutput;
}

export interface BridgeProcessOptions {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

export class BridgeSurroundings {
  private constructor(
    private readonly root: string,
    private readonly appDir: string,
  ) {}

  static async create(): Promise<BridgeSurroundings> {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'agent-bridge-surroundings-')));
    await Promise.all(['home', 'tmp'].map((name) => mkdir(join(root, name))));
    return new BridgeSurroundings(root, await copyCheckout(join(root, 'checkout')));
  }

  get launcher(): string {
    return join(this.appDir, 'bin/agent-bridge');
  }

  state(): Promise<FolderState> {
    return stateOf(this.root);
  }

  spawn({ args, command, env }: BridgeProcessOptions): BridgeProcess {
    const child = spawn(command, args, {
      cwd: this.appDir,
      env: {
        PATH: process.env['PATH'],
        HOME: join(this.root, 'home'),
        TMPDIR: join(this.root, 'tmp'),
        ...env,
      },
    });
    const output = new MemoryOutput();
    child.stdout.pipe(output, { end: false });
    child.stderr.pipe(output, { end: false });
    onTestFinished(() => {
      child.kill('SIGKILL');
    });
    return { child, output };
  }

  remove(): Promise<void> {
    return rm(this.root, { recursive: true, force: true });
  }
}
