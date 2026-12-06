// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../types/modules.d.ts" />
import { Duplex } from 'readable-stream';
import { Buffer } from '../shims/buffer';
import { decodedChunk } from './base64-chunk';
import { ChannelWriter } from './channel-writer';
import { IdleTimer } from './idle-timer';
import { nodeSocketError } from './socket-errors';
import { installedSocketLink, type SocketLink } from './socket-link';
import { describeIssues, SocketToHostSchema, type SocketToWorker } from './socket-protocol';

export interface RelayConnectOptions {
  readonly host: string;
  readonly port: number;
  readonly servername?: string;
}

interface Channel {
  readonly link: SocketLink;
  readonly id: number;
  readonly writer: ChannelWriter;
}

const connectionReset = (): Error => nodeSocketError('ECONNRESET', 'read ECONNRESET');
const WRITE_PENDING = 'Cannot upgrade a socket while a write is pending';

export class RelaySocket extends Duplex {
  connecting = false;
  encrypted = false;
  authorized = false;
  bytesReceived = 0;
  bytesWritten = 0;
  remoteAddress: string | undefined;
  remotePort: number | undefined;
  private channel: Channel | undefined;
  private transport: RelaySocket | undefined;
  private upgradedTo: RelaySocket | undefined;
  private hostClosed = false;
  private flowPaused = false;
  private readonly idle = new IdleTimer(() => this.emit('timeout'));

  constructor() {
    super({ allowHalfOpen: false, emitClose: true, autoDestroy: true });
  }

  open(options: RelayConnectOptions, tls: boolean): this {
    const link = installedSocketLink();
    if (link === undefined) {
      return this.failSoon('ENOTCONN', 'The socket relay is not installed');
    }
    if (!Number.isInteger(options.port) || options.port < 1 || options.port > 65_535) {
      return this.failSoon(
        'ERR_SOCKET_BAD_PORT',
        `Port should be > 0 and < 65536. Received ${String(options.port)}.`,
      );
    }
    const { host, port, servername } = options;
    const request = SocketToHostSchema.safeParse({
      type: 'connect',
      id: 0,
      host,
      port,
      tls,
      ...(servername === undefined ? {} : { servername }),
    });
    if (!request.success) {
      return this.failSoon('ERR_INVALID_ARG_VALUE', describeIssues(request.error));
    }
    this.connecting = true;
    this.remoteAddress = host;
    this.remotePort = port;
    const id = link.open((message) => {
      this.handle(message);
    });
    const writer = new ChannelWriter((data, whole) =>
      link.post({ type: 'write', id, data, whole }),
    );
    this.channel = { link, id, writer };
    link.post({ ...request.data, id });
    return this;
  }

  upgradeTo(secure: RelaySocket, servername: string): void {
    const channel = this.channel;
    if (
      channel === undefined ||
      this.destroyed ||
      this.hostClosed ||
      this.upgradedTo !== undefined
    ) {
      secure.failSoon('EPROTO', 'Cannot upgrade a socket that is not connected');
      return;
    }
    if (channel.writer.hasParkedWrite) {
      secure.failSoon('EPROTO', WRITE_PENDING);
      this.destroy(nodeSocketError('EPROTO', WRITE_PENDING));
      return;
    }
    this.upgradedTo = secure;
    secure.adopt(channel, this);
    if (this.flowPaused) {
      this.flowPaused = false;
      channel.link.post({ type: 'resume', id: channel.id });
    }
    channel.link.post({ type: 'upgrade', id: channel.id, servername });
  }

  setTimeout(ms: number, listener?: () => void): this {
    if (!this.destroyed) {
      this.idle.set(ms);
    }
    if (listener !== undefined) {
      this.toggleListener('timeout', listener, ms > 0);
    }
    return this;
  }

  setKeepAlive(): this {
    return this;
  }

  setNoDelay(): this {
    return this;
  }

  ref(): this {
    return this;
  }

  unref(): this {
    return this;
  }

  override _read(): void {
    if (!this.flowPaused || this.channel === undefined) {
      return;
    }
    this.flowPaused = false;
    this.channel.link.post({ type: 'resume', id: this.channel.id });
  }

  override _write(
    chunk: unknown,
    encoding: string,
    callback: (error?: Error | null) => void,
  ): void {
    if (this.channel === undefined) {
      callback(nodeSocketError('ENOTCONN', 'This socket is not connected'));
      return;
    }
    if (this.upgradedTo !== undefined) {
      callback(nodeSocketError('EPROTO', 'This socket was upgraded to TLS'));
      return;
    }
    if (this.hostClosed) {
      callback(nodeSocketError('EPIPE', 'write EPIPE'));
      return;
    }
    const bytes = chunk instanceof Uint8Array ? chunk : Buffer.from(String(chunk), encoding);
    this.bytesWritten += bytes.byteLength;
    this.idle.touch();
    this.channel.writer.write(bytes, callback);
  }

  override _final(callback: (error?: Error | null) => void): void {
    if (this.channel !== undefined && !this.hostClosed && this.upgradedTo === undefined) {
      this.channel.link.post({ type: 'end', id: this.channel.id });
    }
    callback();
  }

  override _destroy(error: Error | null, callback: (error?: Error | null) => void): void {
    this.connecting = false;
    this.idle.stop();
    this.failWrites(error ?? connectionReset());
    this.releaseChannel();
    this.upgradedTo?.destroy(error ?? undefined);
    this.transport?.destroy();
    callback(error);
  }

  private handle(message: SocketToWorker): void {
    switch (message.type) {
      case 'connected':
        this.onConnected(message.authorized);
        return;
      case 'data':
        this.onData(message.data);
        return;
      case 'secured':
        this.onSecured();
        return;
      case 'error':
        this.destroy(nodeSocketError(message.code, message.message));
        return;
      case 'written':
        this.idle.touch();
        this.channel?.writer.acknowledge(message.bytes);
        return;
      case 'closed':
        this.hostClosed = true;
        this.channel?.writer.fail(connectionReset());
        this.push(null);
    }
  }

  protected onConnected(_authorized: boolean): void {
    this.connecting = false;
    this.emit('connect');
  }

  protected onSecured(): void {
    this.connecting = false;
  }

  protected failSoon(code: string, message: string): this {
    void Promise.resolve().then(() => this.destroy(nodeSocketError(code, message)));
    return this;
  }

  private adopt(channel: Channel, transport: RelaySocket): void {
    this.channel = channel;
    this.transport = transport;
    this.connecting = true;
    this.remoteAddress = transport.remoteAddress;
    this.remotePort = transport.remotePort;
    channel.link.listen(channel.id, (message) => {
      this.handle(message);
    });
  }

  private onData(data: string): void {
    const bytes = decodedChunk(data);
    if (bytes === undefined) {
      this.destroy(nodeSocketError('EPROTO', 'Malformed socket data'));
      return;
    }
    this.bytesReceived += bytes.byteLength;
    this.idle.touch();
    const chunk = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (this.push(chunk) || this.flowPaused || this.channel === undefined) {
      return;
    }
    this.flowPaused = true;
    this.channel.link.post({ type: 'pause', id: this.channel.id });
  }

  private failWrites(error: Error): void {
    if (this.upgradedTo !== undefined) {
      return;
    }
    this.channel?.writer.fail(error);
  }

  private releaseChannel(): void {
    if (this.channel === undefined || this.upgradedTo !== undefined) {
      return;
    }
    this.channel.link.forget(this.channel.id);
    if (!this.hostClosed) {
      this.channel.link.post({ type: 'destroy', id: this.channel.id });
    }
  }

  private toggleListener(event: string, listener: () => void, attach: boolean): void {
    if (attach) {
      this.once(event, listener);
      return;
    }
    this.removeListener(event, listener);
  }
}
