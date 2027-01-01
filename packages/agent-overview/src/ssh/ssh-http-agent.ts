import { Agent } from 'node:http';
import type { Duplex } from 'node:stream';
import type { SshTarget } from '@relay/shared/domain';
import { CommandStream } from './command-stream';
import { sshForwardArguments } from './ssh-command';

export interface SshHttpLimits {
  readonly commandMs: number;
  readonly reuseMs: number;
}

export interface SshHttpAgentOptions {
  readonly target: SshTarget;
  readonly servicePort: number;
  readonly sshFile?: string;
  readonly limits?: SshHttpLimits;
}

const DEFAULT_LIMITS: SshHttpLimits = { commandMs: 60_000, reuseMs: 30_000 };
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_CONNECTIONS = 2;

export class SshHttpAgent extends Agent {
  private readonly retired = new WeakSet<Duplex>();

  constructor(private readonly ssh: SshHttpAgentOptions) {
    super({ keepAlive: true, maxSockets: MAX_CONNECTIONS });
  }

  override createConnection(): Duplex {
    const { commandMs, reuseMs } = this.ssh.limits ?? DEFAULT_LIMITS;
    const stream = new CommandStream({
      file: this.ssh.sshFile ?? 'ssh',
      args: sshForwardArguments(this.ssh.target, this.ssh.servicePort),
      timeoutMs: commandMs,
      maxBytes: MAX_BYTES,
    });
    const retirement = setTimeout(() => {
      this.retire(stream);
    }, reuseMs);
    stream.once('close', () => {
      clearTimeout(retirement);
    });
    return stream;
  }

  override keepSocketAlive(stream: Duplex): boolean {
    return !this.retired.has(stream);
  }

  private retire(stream: Duplex): void {
    this.retired.add(stream);
    const idle = Object.values(this.freeSockets).flat() as (Duplex | undefined)[];
    if (idle.includes(stream)) {
      stream.destroy();
    }
  }
}
