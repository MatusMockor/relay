import { ForbiddenError, ProviderError } from '@relay/engine';
import { delay } from '../api/delay';
import { SLACK_INVALID_MESSAGE, slackTransferFailed } from '../api/slack-api-errors';
import type { SlackTokens, SlackWebClient } from '../api/slack-web-client';
import { parseUrl, type SlackNetworkPolicy } from '../network-policy';
import { DeliveryQueue } from './delivery-queue';
import { concernsViewer } from './event-audience';
import { DEFAULT_RECONNECT_POLICY, ReconnectDelay, type ReconnectPolicy } from './reconnect-delay';
import { SeenEvents } from './seen-events';
import { SocketConnection } from './socket-connection';
import { readPayload, type SlackRawEvent, type SocketViewer } from './socket-frames';

export interface SocketModeListener {
  onConnected(): void;
  onGap(): void;
  onAttemptFailed(error: Error): void;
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

export interface SocketModeIdentity extends SocketViewer {
  readonly tokens: SlackTokens;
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
  private readonly deliveries: DeliveryQueue;

  constructor(
    private readonly deps: SocketModeDeps,
    private readonly identity: SocketModeIdentity,
    private readonly listener: SocketModeListener,
  ) {
    this.deliveries = new DeliveryQueue(() => {
      this.listener.onGap();
    });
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

  close(): void {
    this.lifetime.abort();
    this.deliveries.clear();
    this.current = null;
    for (const connection of this.connections) {
      connection.terminate();
    }
  }

  private async replace(waitMs = 0): Promise<void> {
    if (this.replacing || this.closed) {
      return;
    }
    this.replacing = true;
    await delay(waitMs, this.lifetime.signal);
    while (!(await this.connect())) {
      await delay(this.reconnectDelay.next(), this.lifetime.signal);
    }
    this.replacing = false;
  }

  private async connect(): Promise<boolean> {
    try {
      const { url } = await this.deps.api.call(
        this.identity.tokens,
        'apps.connections.open',
        {},
        { signal: this.lifetime.signal, waitsForLimit: false },
      );
      await this.open(this.checkedUrl(url));
      return this.closed || this.current !== null;
    } catch (error) {
      this.attemptFailed(error instanceof Error ? error : slackTransferFailed());
      return this.closed;
    }
  }

  private attemptFailed(error: Error): void {
    if (this.closed) {
      return;
    }
    if (error instanceof ForbiddenError) {
      this.fail(error);
      return;
    }
    this.listener.onAttemptFailed(error);
  }

  private checkedUrl(value: string): URL {
    const url = parseUrl(value);
    if (url === null || !this.deps.network.isSocketUrl(url)) {
      throw new ProviderError(SLACK_INVALID_MESSAGE);
    }
    return url;
  }

  private open(url: URL): Promise<void> {
    this.lifetime.signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const connection: SocketConnection = new SocketConnection(
        url,
        {
          onHello: () => {
            this.adopt(connection);
            resolve();
          },
          onPayload: (payload) => {
            this.accept(payload);
          },
          onDisconnect: (reason) => {
            this.leave(connection, reason);
          },
          onClosed: () => {
            this.connections.delete(connection);
            reject(slackTransferFailed());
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
    if (this.closed) {
      return;
    }
    const previous = this.current;
    this.current = { connection, since: this.now() };
    previous?.connection.close();
    this.deliveries.push(() => {
      this.listener.onConnected();
    });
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
    const waitMs = this.reconnectDelay.afterLoss(this.now() - this.current.since);
    this.current = null;
    void this.replace(waitMs);
  }

  private fail(error: Error): void {
    this.close();
    this.listener.onFailed(error);
  }

  private accept(raw: unknown): void {
    const payload = readPayload(raw);
    if (payload.kind === 'ignored') {
      return;
    }
    if (payload.kind === 'overflow') {
      if (payload.workspaceId !== null && payload.workspaceId !== this.identity.workspaceId) {
        return;
      }
      this.deliveries.push(() => {
        this.listener.onGap();
      });
      return;
    }
    if (!concernsViewer(payload, this.identity)) {
      return;
    }
    const { event, id } = payload;
    if (this.seen.addIfNew(id)) {
      this.deliveries.push(() => this.listener.onEvent(event));
    }
  }
}
