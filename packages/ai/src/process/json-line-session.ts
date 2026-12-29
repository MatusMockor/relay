import { execa } from 'execa';
import { pathWithExecutable } from './executable-path';
import { ownsProcessGroup, reapProcessGroup } from './process-group';

const FORCE_KILL_AFTER_MS = 2_000;

export interface JsonLineSession {
  send(message: object): void;
  receive<T>(read: (message: unknown) => T | null): Promise<T>;
}

export interface JsonLineSessionOptions {
  readonly executable: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly timeoutMs: number;
}

export async function withJsonLineSession<T>(
  options: JsonLineSessionOptions,
  talk: (session: JsonLineSession) => Promise<T>,
): Promise<T> {
  const subprocess = execa(options.executable, [...options.args], {
    cwd: options.cwd,
    env: { NO_COLOR: '1', PATH: pathWithExecutable(options.executable) },
    timeout: options.timeoutMs,
    forceKillAfterDelay: FORCE_KILL_AFTER_MS,
    detached: ownsProcessGroup(),
    reject: false,
    stdin: 'pipe',
    stderr: 'ignore',
    buffer: false,
  });
  subprocess.once('exit', () => {
    reapProcessGroup(subprocess.pid, FORCE_KILL_AFTER_MS);
  });
  subprocess.stdin.on('error', () => undefined);
  const lines = subprocess.iterable({ from: 'stdout' })[Symbol.asyncIterator]();
  try {
    return await talk({
      send: (message) => {
        subprocess.stdin.write(`${JSON.stringify(message)}\n`);
      },
      receive: (read) => receiveFrom(lines, read),
    });
  } finally {
    subprocess.stdin.end();
    subprocess.kill();
    void lines.return?.().catch(() => undefined);
    await subprocess;
  }
}

async function receiveFrom<T>(
  lines: AsyncIterator<unknown>,
  read: (message: unknown) => T | null,
): Promise<T> {
  for (;;) {
    const next = await lines.next();
    if (next.done === true) {
      throw new Error('The CLI ended before it answered');
    }
    const answer = read(parseLine(String(next.value)));
    if (answer !== null) {
      return answer;
    }
  }
}

function parseLine(line: string): unknown {
  try {
    return JSON.parse(line) as unknown;
  } catch (_error) {
    return null;
  }
}
