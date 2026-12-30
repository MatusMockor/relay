import { type Agent } from 'node:http';
import type { PaperclipConnection } from '@relay/shared/domain';
import type { HttpTransport } from '../http/http-transport';
import { NodeHttpTransport } from '../http/node-http-transport';
import { SshHttpAgent } from '../ssh/ssh-http-agent';

export interface PaperclipLink {
  readonly origin: string;
  readonly transport: HttpTransport;
  close(): void;
}

export interface PaperclipConnectorOptions {
  readonly sshFile?: string;
}

const agentLink = (origin: string, agent: Agent): PaperclipLink => ({
  origin,
  transport: new NodeHttpTransport({ agent, timeoutMs: 20_000 }),
  close: () => {
    agent.destroy();
  },
});

export const connectPaperclip = (
  connection: PaperclipConnection,
  options: PaperclipConnectorOptions = {},
): PaperclipLink => {
  if (connection.kind === 'direct') {
    return {
      origin: new URL(connection.baseUrl).origin,
      transport: new NodeHttpTransport(),
      close: () => undefined,
    };
  }
  return agentLink(
    `http://127.0.0.1:${String(connection.servicePort)}`,
    new SshHttpAgent({
      target: connection.target,
      servicePort: connection.servicePort,
      ...(options.sshFile === undefined ? {} : { sshFile: options.sshFile }),
    }),
  );
};
