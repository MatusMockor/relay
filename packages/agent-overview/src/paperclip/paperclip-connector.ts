import { type Agent } from 'node:http';
import type { PaperclipConnection } from '@relay/shared/domain';
import type { HttpTransport } from '../http/http-transport';
import { NodeHttpTransport, type NodeHttpTransportOptions } from '../http/node-http-transport';
import { SshHttpAgent, type SshHttpLimits } from '../ssh/ssh-http-agent';

export interface PaperclipLink {
  readonly origin: string;
  readonly transport: HttpTransport;
  close(): void;
}

export interface PaperclipConnectorOptions {
  readonly sshFile?: string;
  readonly limits?: PaperclipLinkLimits;
}

export interface PaperclipLinkLimits {
  readonly timeoutMs: number;
  readonly maxBytes: number;
  readonly ssh: SshHttpLimits;
}

const agentLink = (
  origin: string,
  agent: Agent,
  limits: NodeHttpTransportOptions,
): PaperclipLink => ({
  origin,
  transport: new NodeHttpTransport({ timeoutMs: 20_000, ...limits, agent }),
  close: () => {
    agent.destroy();
  },
});

export const connectPaperclip = (
  connection: PaperclipConnection,
  options: PaperclipConnectorOptions = {},
): PaperclipLink => {
  const { limits } = options;
  const http =
    limits === undefined ? {} : { timeoutMs: limits.timeoutMs, maxBytes: limits.maxBytes };
  if (connection.kind === 'direct') {
    return {
      origin: new URL(connection.baseUrl).origin,
      transport: new NodeHttpTransport(http),
      close: () => undefined,
    };
  }
  return agentLink(
    `http://127.0.0.1:${String(connection.servicePort)}`,
    new SshHttpAgent({
      target: connection.target,
      servicePort: connection.servicePort,
      ...(options.sshFile === undefined ? {} : { sshFile: options.sshFile }),
      ...(limits === undefined ? {} : { limits: limits.ssh }),
    }),
    http,
  );
};
