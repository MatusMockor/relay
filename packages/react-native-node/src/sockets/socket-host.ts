import { base64ByteLength, decodedChunk } from './base64-chunk';
import { type DevRoutes, NO_DEV_ROUTES } from './dev-routes';
import type { DevTrust } from './dev-trust';
import { HostConnections } from './host-connections';
import type { HostSocketState } from './host-socket-state';
import type { RawSocketFactory, RawTlsOptions } from './raw-socket';
import { type SocketTarget, toNodeSocketError } from './socket-errors';
import {
  describeIssues,
  type SocketLog,
  type SocketToHost,
  SocketToHostSchema,
  type SocketToWorker,
} from './socket-protocol';
import { MAX_COMMAND_BYTES, type StartTlsCommand, startTlsCommandOf } from './starttls-watch';

type ConnectCommand = Extract<SocketToHost, { type: 'connect' }>;

const QUEUE_FULL = 'Too much data written before the TLS handshake finished';
const EARLY_UPGRADE = 'STARTTLS upgrade requested before the server accepted it';
const PLAINTEXT_DURING_STARTTLS = 'Plaintext write while a STARTTLS upgrade is pending';

const startTlsCommandIn = (data: string): StartTlsCommand | undefined => {
  if (base64ByteLength(data) > MAX_COMMAND_BYTES) {
    return undefined;
  }
  const bytes = decodedChunk(data);
  return bytes === undefined ? undefined : startTlsCommandOf(bytes);
};

export class SocketHost {
  private readonly connections: HostConnections;

  constructor(
    factory: RawSocketFactory,
    post: (message: SocketToWorker) => boolean,
    private readonly trust: DevTrust,
    private readonly log: SocketLog = () => undefined,
    private readonly routes: DevRoutes = NO_DEV_ROUTES,
  ) {
    this.connections = new HostConnections(factory, post, log);
  }

  receive(message: unknown): void {
    const parsed = SocketToHostSchema.safeParse(message);
    if (!parsed.success) {
      this.log('warn', `Dropped malformed socket command: ${describeIssues(parsed.error)}`);
      return;
    }
    try {
      this.dispatch(parsed.data);
    } catch (error) {
      this.failOnException(parsed.data.id, error);
    }
  }

  closeAll(): void {
    this.connections.closeAll();
  }

  private dispatch(message: SocketToHost): void {
    if (message.type === 'connect') {
      this.open(message);
      return;
    }
    const state = this.connections.get(message.id);
    if (state === undefined) {
      return;
    }
    switch (message.type) {
      case 'write':
        this.write(message.id, state, message.data, message.whole);
        return;
      case 'upgrade':
        this.upgrade(message.id, state, message.servername);
        return;
      case 'pause':
        state.pauseFlow();
        return;
      case 'resume':
        state.resumeFlow();
        return;
      case 'end':
        state.raw.end();
        return;
      case 'destroy':
        this.connections.destroy(message.id, state);
    }
  }

  private open({ id, host, port, tls, servername }: ConnectCommand): void {
    if (this.connections.get(id) !== undefined) {
      return;
    }
    const target = this.routes.routeFor(host, port);
    const peerName = target.host === host ? undefined : target.host;
    const name = peerName ?? servername ?? host;
    this.connections.open(id, target, tls ? this.tlsOptions(target, name) : undefined, peerName);
  }

  private write(id: number, state: HostSocketState, data: string, whole: boolean): void {
    if (state.watchesStartTls) {
      this.connections.fail(id, state, { code: 'EPROTO', message: PLAINTEXT_DURING_STARTTLS });
      return;
    }
    const command = state.secure || !whole ? undefined : startTlsCommandIn(data);
    if (command !== undefined) {
      state.holdForUpgrade(command);
    }
    if (!this.connections.send(id, state, data)) {
      this.connections.fail(id, state, { code: 'ENOBUFS', message: QUEUE_FULL });
    }
  }

  private upgrade(id: number, state: HostSocketState, servername: string): void {
    const tls = this.tlsOptions(state.target, state.peerName ?? servername);
    if (state.fresh) {
      this.connections.reconnectWithTls(id, state, tls);
      return;
    }
    if (!state.awaitingUpgrade) {
      this.connections.fail(id, state, { code: 'EPROTO', message: EARLY_UPGRADE });
      return;
    }
    this.connections.startTls(id, state, tls);
  }

  private failOnException(id: number, error: unknown): void {
    const state = this.connections.get(id);
    if (state === undefined) {
      this.log('error', `Socket command failed: ${String(error)}`);
      return;
    }
    this.connections.fail(id, state, toNodeSocketError(error, state.target));
  }

  private tlsOptions(target: SocketTarget, servername: string): RawTlsOptions {
    const pin = this.trust.pinFor(target.host, target.port);
    return pin === undefined ? { servername } : { servername, pinnedCertificatePem: pin };
  }
}
