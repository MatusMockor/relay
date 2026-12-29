import { type ChildProcess, spawn } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MemoryOutput } from '@relay/discord-bridge/testing';
import { onTestFinished } from 'vitest';

const APP_DIR = fileURLToPath(new URL('../..', import.meta.url));

export interface BridgeProcess {
  readonly child: ChildProcess;
  readonly output: MemoryOutput;
}

export interface BridgeProcessOptions {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
  readonly writableDir: string;
}

const onlyWritingTo = (directory: string): string =>
  [
    '--permission',
    '--allow-fs-read=*',
    `--allow-fs-write=${directory}`,
    '--allow-addons',
    '--allow-child-process',
    '--allow-worker',
    '--disable-warning=SecurityWarning',
  ].join(' ');

export const spawnWithReadOnlyCheckout = async (
  options: BridgeProcessOptions,
): Promise<BridgeProcess> => {
  const { command, args, env, writableDir } = options;
  const child = spawn(command, args, {
    cwd: APP_DIR,
    env: { ...process.env, ...env, NODE_OPTIONS: onlyWritingTo(await realpath(writableDir)) },
  });
  const output = new MemoryOutput();
  child.stdout.pipe(output, { end: false });
  child.stderr.pipe(output, { end: false });
  onTestFinished(() => {
    child.kill('SIGKILL');
  });
  return { child, output };
};

export const LAUNCHER = join(APP_DIR, 'bin/agent-bridge');
