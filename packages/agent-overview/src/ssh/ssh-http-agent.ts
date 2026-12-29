import { Agent } from 'node:http';
import type { Duplex } from 'node:stream';
import type { SshTarget } from '@relay/shared/domain';
import { CommandStream } from './command-stream';
import { sshForwardArguments } from './ssh-command';

export interface SshHttpAgentOptions {
  readonly target: SshTarget;
  readonly servicePort: number;
  readonly sshFile?: string;
}

const COMMAND_TIMEOUT_MS = 60_000;
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_CONNECTIONS = 2;

export class SshHttpAgent extends Agent {
  constructor(private readonly ssh: SshHttpAgentOptions) {
    super({ keepAlive: true, maxSockets: MAX_CONNECTIONS });
  }

  override createConnection(): Duplex {
    return new CommandStream({
      file: this.ssh.sshFile ?? 'ssh',
      args: sshForwardArguments(this.ssh.target, this.ssh.servicePort),
      timeoutMs: COMMAND_TIMEOUT_MS,
      maxBytes: MAX_BYTES,
    });
  }

  override keepSocketAlive(): boolean {
    return true;
  }

  override reuseSocket(): void {
    return;
  }
}
