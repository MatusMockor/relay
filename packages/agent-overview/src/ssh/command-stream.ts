import { type ChildProcess, execFile } from 'node:child_process';
import { Duplex } from 'node:stream';
import { sshFailure } from './ssh-failure';

export interface CommandStreamOptions {
  readonly file: string;
  readonly args: readonly string[];
  readonly timeoutMs: number;
  readonly maxBytes: number;
}

export class CommandStream extends Duplex {
  private readonly child: ChildProcess;

  constructor(options: CommandStreamOptions) {
    super();
    this.child = execFile(
      options.file,
      [...options.args],
      { encoding: 'buffer', timeout: options.timeoutMs, maxBuffer: options.maxBytes },
      (error, _stdout, stderr) => {
        if (error !== null) {
          this.destroy(sshFailure(error, stderr.toString('utf8')));
          return;
        }
        this.push(null);
      },
    );
    this.child.stdout?.on('data', (chunk: Buffer) => {
      this.push(chunk);
    });
    this.child.stdin?.on('error', () => undefined);
  }

  ref(): this {
    return this;
  }

  setTimeout(): this {
    return this;
  }

  override _read(): void {
    return;
  }

  override _write(chunk: Buffer, _encoding: BufferEncoding, done: () => void): void {
    if (this.child.stdin?.writable !== true) {
      done();
      return;
    }
    this.child.stdin.write(chunk, () => {
      done();
    });
  }

  override _final(done: () => void): void {
    this.child.stdin?.end();
    done();
  }

  override _destroy(error: Error | null, done: (error: Error | null) => void): void {
    this.child.kill();
    done(error);
  }
}
