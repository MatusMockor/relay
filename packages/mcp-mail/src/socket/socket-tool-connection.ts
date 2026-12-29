import { createConnection } from 'node:net';
import type { z } from 'zod';
import { JsonLineChannel } from './json-line-channel';
import { HelloReplySchema, SocketResponseSchema, type SocketMethodName } from './socket-protocol';

export interface SocketConnectionOptions {
  readonly handshakeTimeoutMs?: number;
  readonly requestTimeoutMs?: number;
  readonly maxFrameBytes?: number;
}

const DEFAULT_HANDSHAKE_TIMEOUT_MS = 5_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;

interface Pending {
  readonly resolve: (value: unknown) => void;
  readonly reject: (error: Error) => void;
}

export class SocketToolConnection {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private closed = false;

  private constructor(
    private readonly channel: JsonLineChannel,
    private readonly requestTimeoutMs: number,
  ) {
    channel.onClose(() => {
      this.closed = true;
      this.failAll(new Error('Relay mail tools connection closed'));
    });
  }

  static async connect(
    path: string,
    token: string,
    options: SocketConnectionOptions = {},
  ): Promise<SocketToolConnection> {
    const socket = createConnection(path);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.on('error', reject);
    });
    const channel = new JsonLineChannel(socket, options.maxFrameBytes);
    const connection = new SocketToolConnection(
      channel,
      options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS,
    );
    await connection.handshake(token, options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS);
    return connection;
  }

  onClose(listener: () => void): void {
    this.channel.onClose(listener);
  }

  close(): void {
    this.channel.close();
  }

  async call<T>(method: SocketMethodName, params: unknown, schema: z.ZodType<T>): Promise<T> {
    if (this.closed) {
      throw new Error('Relay mail tools connection closed');
    }
    const id = this.nextId++;
    const raw = await new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Relay mail tools request ${method} timed out`));
      }, this.requestTimeoutMs);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      this.channel.send({ id, method, params });
    });
    return schema.parse(raw);
  }

  private handshake(token: string, timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        fail(new Error('Relay mail tools handshake timed out'));
      }, timeoutMs);
      const fail = (error: Error) => {
        clearTimeout(timer);
        this.channel.destroy();
        reject(error);
      };
      const ready = () => {
        clearTimeout(timer);
        resolve();
      };
      this.channel.onClose(() => {
        fail(new Error('Relay mail tools connection closed before the handshake'));
      });
      this.channel.onMessage((message) => {
        this.receive(message, ready, fail);
      });
      this.channel.send({ type: 'hello', token });
    });
  }

  private receive(message: unknown, ready: () => void, rejected: (error: Error) => void): void {
    const hello = HelloReplySchema.safeParse(message);
    if (hello.success && hello.data.type === 'ready') {
      ready();
      return;
    }
    if (hello.success && hello.data.type === 'rejected') {
      rejected(new Error(hello.data.message));
      return;
    }
    const response = SocketResponseSchema.safeParse(message);
    const pending = response.success ? this.pending.get(response.data.id) : undefined;
    if (!response.success || pending === undefined) {
      return;
    }
    this.pending.delete(response.data.id);
    if (response.data.ok) {
      pending.resolve(response.data.result);
      return;
    }
    pending.reject(new Error(response.data.error));
  }

  private failAll(error: Error): void {
    for (const pending of this.pending.values()) {
      pending.reject(error);
    }
    this.pending.clear();
  }
}
