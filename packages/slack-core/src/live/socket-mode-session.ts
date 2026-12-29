import { ForbiddenError, ProviderError } from '@relay/engine';
import { delay } from '../api/delay';
import { SLACK_INVALID_MESSAGE } from '../api/slack-api-errors';
import type { SlackTokens, SlackWebClient } from '../api/slack-web-client';
import { parseUrl, type SlackNetworkPolicy } from '../network-policy';
import { DEFAULT_RECONNECT_POLICY, ReconnectDelay, type ReconnectPolicy } from './reconnect-delay';
import { SeenEvents } from './seen-events';
import { SocketConnection } from './socket-connection';
import { readPayload, type SlackRawEvent } from './socket-frames';

export interface SocketModeListener {
  onConnected(): void;
  onGap(): void;
  onDisconnected(): void;
  onFailed(error: Error): void;
  onEvent(event: SlackRawEvent): Promise<void> | void;
}

export interface SocketModeOptions {
  readonly helloTimeoutMs?: number;
  readonly pingIntervalMs?: number;
  readonly reconnect?: Partial<ReconnectPolicy>;
  readonly now?: () => number;
}

export interface SocketModeDeps {
  readonly api: SlackWebClient;
  readonly network: SlackNetworkPolicy;
  readonly options?: SocketModeOptions;
}

const DEFAULT_HELLO_TIMEOUT_MS = 10_000;
const DEFAULT_PING_INTERVAL_MS = 10_000;

export const SOCKET_MODE_DISABLED_MESSAGE =
  'Socket Mode je v Slack aplikácii vypnutý. Zapni ho a pripoj workspace znova.';

interface Current {
  readonly connection: SocketConnection;
  readonly since: number;
}

export class SocketModeSession {
  private readonly lifetime = new AbortController();
  private readonly seen = new SeenEvents();
  private readonly now: () => number;
  private readonly reconnectDelay: ReconnectDelay;
  private readonly connections = new Set<SocketConnection>();
  private current: Current | null = null;
  private replacing = false;
  private processing: Promise<void> = Promise.resolve();

  constructor(
    private readonly deps: SocketModeDeps,
    private readonly tokens: SlackTokens,
    private readonly listener: SocketModeListener,
  ) {
    this.now = deps.options?.now ?? Date.now;
    this.reconnectDelay = new ReconnectDelay({
      ...DEFAULT_RECONNECT_POLICY,
      ...deps.options?.reconnect,
    });
  }

  get closed(): boolean {
    return this.lifetime.signal.aborted;
  }

  start(): void {
    void this.replace();
  }

  async close(): Promise<void> {
    this.lifetime.abort();
    this.current = null;
    for (const connection of this.connections) {
      connection.terminate();
    }
    await this.processing;
  }

  private async replace(): Promise<void> {
    if (this.replacing || this.closed) {
      return;
    }
    this.replacing = true;
    while (!this.closed) {
      if ((await this.connect()) && this.current !== null) {
        break;
      }
      await delay(this.reconnectDelay.next(), this.lifetime.signal);
    }
    this.replacing = false;
  }

  private async connect(): Promise<boolean> {
    try {
      const { url } = await this.deps.api.call(
        this.tokens,
        'apps.connections.open',
        {},
        { signal: this.lifetime.signal },
      );
      return await this.open(this.checkedUrl(url));
    } catch (error) {
      if (this.closed) {
        return false;
      }
      if (error instanceof ForbiddenError) {
        this.fail(error);
      }
      return false;
    }
  }

  private checkedUrl(value: string): URL {
    const url = parseUrl(value);
    if (url === null || !this.deps.network.isSocketUrl(url)) {
      throw new ProviderError(SLACK_INVALID_MESSAGE);
    }
    return url;
  }

  private open(url: URL): Promise<boolean> {
    if (this.closed) {
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      const connection: SocketConnection = new SocketConnection(
        url,
        {
          onHello: () => {
            this.adopt(connection);
            resolve(true);
          },
          onPayload: (payload) => {
            this.accept(payload);
          },
          onDisconnect: (reason) => {
            this.leave(connection, reason);
          },
          onClosed: () => {
            this.connections.delete(connection);
            resolve(false);
            this.lost(connection);
          },
        },
        {
          helloTimeoutMs: this.deps.options?.helloTimeoutMs ?? DEFAULT_HELLO_TIMEOUT_MS,
          pingIntervalMs: this.deps.options?.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS,
          now: this.now,
        },
      );
      this.connections.add(connection);
    });
  }

  private adopt(connection: SocketConnection): void {
    const previous = this.current;
    this.current = { connection, since: this.now() };
    previous?.connection.close();
    this.listener.onConnected();
  }

  private leave(connection: SocketConnection, reason: string): void {
    if (this.closed) {
      return;
    }
    if (reason === 'link_disabled') {
      this.fail(new ForbiddenError(SOCKET_MODE_DISABLED_MESSAGE));
      return;
    }
    if (this.current?.connection !== connection) {
      return;
    }
    void this.replace();
  }

  private lost(connection: SocketConnection): void {
    if (this.closed || this.current?.connection !== connection) {
      return;
    }
    this.reconnectDelay.settled(this.now() - this.current.since);
    this.current = null;
    this.listener.onDisconnected();
    void this.replace();
  }

  private fail(error: Error): void {
    void this.close();
    this.listener.onFailed(error);
  }

  private accept(raw: unknown): void {
    const payload = readPayload(raw);
    if (payload.kind === 'ignored') {
      return;
    }
    if (payload.kind === 'overflow') {
      this.listener.onGap();
      return;
    }
    if (!this.seen.addIfNew(payload.id)) {
      return;
    }
    this.processing = this.processing.then(async () => {
      if (this.closed) {
        return;
      }
      await this.deliver(payload.event);
    });
  }

  private async deliver(event: SlackRawEvent): Promise<void> {
    try {
      await this.listener.onEvent(event);
    } catch {
      this.listener.onGap();
    }
  }
}
