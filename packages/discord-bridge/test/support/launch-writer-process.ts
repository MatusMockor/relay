import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { expect, onTestFinished } from 'vitest';

const PACKAGE_DIR = fileURLToPath(new URL('../..', import.meta.url));

export class LaunchWriterProcess {
  private readonly answers: AsyncIterator<string>;

  private constructor(private readonly child: ChildProcessWithoutNullStreams) {
    this.answers = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  }

  static async start(dataDir: string): Promise<LaunchWriterProcess> {
    const child = spawn(
      process.execPath,
      ['--import', 'tsx', 'test/support/launch-writer.ts', dataDir],
      { cwd: PACKAGE_DIR, env: { ...process.env, TSX_DISABLE_CACHE: '1' } },
    );
    onTestFinished(() => {
      child.kill('SIGKILL');
    });
    const writer = new LaunchWriterProcess(child);
    await writer.answered('ready');
    return writer;
  }

  async ask(command: string): Promise<void> {
    this.child.stdin.write(`${command}\n`);
    await this.answered(command);
  }

  async stop(): Promise<unknown[]> {
    const ended = once(this.child, 'exit');
    this.child.stdin.end();
    return ended;
  }

  private async answered(expected: string): Promise<void> {
    expect((await this.answers.next()).value).toBe(expected);
  }
}
