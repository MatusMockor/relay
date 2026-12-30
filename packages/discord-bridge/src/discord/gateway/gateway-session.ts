import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { GatewayDispatchEvents } from '@discordjs/core';
import type { REST } from '@discordjs/rest';
import { WebSocketShardEvents, WebSocketShardStatus, type WebSocketManager } from '@discordjs/ws';
import type { Clock } from '@relay/agent-launch';
import { CLOSE_GRACE_MS, HANDSHAKE_GRACE_MS } from '../../runtime/stop-grace';
import { summarizeFailure, type DiscordLog } from '../log';
import { createGuardedRest } from '../rest/guarded-rest';
import { gatewayDiscoveryRoute } from '../rest/route-policy';
import { DEFAULT_BACKOFF, backoffDelay, type BackoffPolicy } from './backoff';
import { ConnectionGate } from './connection-gate';
import {
  GatewayFatalError,
  fatalCloseReason,
  isInvalidToken,
  type GatewayFatalReason,
} from './gateway-failure';
import { ValidatedWebSocketManager } from './gateway-information';
import { IdentifyTurns } from './identify-turns';
import type { IdentifyWindowRepository } from './identify-window';
import { pause } from './pause';

export interface GatewaySessionOptions {
  token: string;
  applicationId: string;
  identifyWindows: IdentifyWindowRepository;
  clock: Clock;
  apiUrl: string;
  log: DiscordLog;
  onInteraction: (payload: unknown) => void;
  onFatal: (reason: GatewayFatalReason) => void;
  backoff?: Partial<BackoffPolicy>;
  closeGraceMs?: number;
}

export class GatewaySession {
  private readonly stopping = new AbortController();
  private readonly backoff: BackoffPolicy;
  private readonly rest: REST;
  private readonly identifies: IdentifyTurns;
  private manager: WebSocketManager | null = null;
  private fatalReason: GatewayFatalReason | null = null;
  private connected = false;

  constructor(private readonly options: GatewaySessionOptions) {
    const { token, apiUrl, applicationId, identifyWindows, clock, log } = options;
    this.backoff = { ...DEFAULT_BACKOFF, ...options.backoff };
    this.identifies = new IdentifyTurns({
      applicationId,
      windows: identifyWindows,
      clock,
      log,
      stopping: this.stopping.signal,
      backoff: this.backoff,
    });
    this.rest = createGuardedRest({ token, apiUrl, policy: gatewayDiscoveryRoute });
  }

  async start(): Promise<void> {
    for (let attempt = 0; !this.stopping.signal.aborted; attempt += 1) {
      const failure = await this.tryConnect();
      if (failure === null) {
        this.connected = true;
        return;
      }
      if (this.fatalReason !== null) {
        throw new GatewayFatalError(this.fatalReason);
      }
      await this.pause(attempt, failure);
    }
  }

  async stop(): Promise<void> {
    this.stopping.abort();
    this.rest.clearHashSweeper();
    this.rest.clearHandlerSweeper();
    if (this.manager === null) {
      return;
    }
    await this.finishHandshake(this.manager);
    await this.close(this.manager);
  }

  private async close(manager: WebSocketManager): Promise<void> {
    const waiting = new AbortController();
    const closing = manager.destroy({ reason: 'Agent bridge is stopping' });
    try {
      await Promise.race([
        closing,
        pause(this.options.closeGraceMs ?? CLOSE_GRACE_MS, waiting.signal),
      ]);
    } finally {
      waiting.abort();
    }
  }

  private async tryConnect(): Promise<Error | null> {
    const manager = this.createManager();
    this.manager = manager;
    const attempt = new AbortController();
    try {
      await Promise.race([
        this.connect(manager),
        once(this.stopping.signal, 'abort', { signal: attempt.signal }),
      ]);
      return null;
    } catch (error) {
      if (isInvalidToken(error)) {
        this.markFatal('invalid-token');
      }
      await manager.destroy();
      return error instanceof Error ? error : new Error('Gateway connection failed');
    } finally {
      attempt.abort();
    }
  }

  private async connect(manager: WebSocketManager): Promise<void> {
    await this.identifies.beforeFirstConnection(manager);
    if (!this.stopping.signal.aborted) {
      await manager.connect();
    }
  }

  private async finishHandshake(manager: WebSocketManager): Promise<void> {
    const statuses = await manager.fetchStatus();
    if (!statuses.some((status) => status === WebSocketShardStatus.Connecting)) {
      return;
    }
    const settled = new AbortController();
    const { signal } = settled;
    await Promise.race([
      once(manager, WebSocketShardEvents.Hello, { signal }),
      once(manager, WebSocketShardEvents.Closed, { signal }),
      delay(HANDSHAKE_GRACE_MS, undefined, { signal }),
    ]).catch(() => undefined);
    settled.abort();
  }

  private createManager(): WebSocketManager {
    const { token, log } = this.options;
    const gate = new ConnectionGate({
      backoff: this.backoff,
      stopping: this.stopping.signal,
      onDelay: (delayMs) => {
        log.write({ event: 'gateway-retry', delayMs, failure: null });
      },
      beforeNewSession: () => this.identifies.beforeReconnect(manager),
    });
    const manager: WebSocketManager = new ValidatedWebSocketManager({
      token,
      rest: this.rest,
      intents: 0,
      shardCount: 1,
      buildIdentifyThrottler: (source) => this.identifies.throttler(source),
      retrieveSessionInfo: () => gate.retrieveSession(),
      updateSessionInfo: (_shardId, session) => {
        gate.updateSession(session);
      },
    });
    manager.on(WebSocketShardEvents.Ready, () => {
      gate.connectionEstablished();
      log.write({ event: 'gateway-ready' });
    });
    manager.on(WebSocketShardEvents.Resumed, () => {
      gate.connectionEstablished();
      log.write({ event: 'gateway-resumed' });
    });
    manager.on(WebSocketShardEvents.SocketError, (error) => {
      log.write({ event: 'gateway-socket-error', failure: summarizeFailure(error) });
    });
    manager.on(WebSocketShardEvents.Error, () => undefined);
    manager.on(WebSocketShardEvents.Closed, (code) => {
      gate.connectionLost();
      this.handleClose(code);
    });
    manager.on(WebSocketShardEvents.Dispatch, (payload) => {
      if (this.stopping.signal.aborted || payload.t !== GatewayDispatchEvents.InteractionCreate) {
        return;
      }
      this.options.onInteraction(payload.d);
    });
    return manager;
  }

  private handleClose(code: number): void {
    this.options.log.write({ event: 'gateway-closed', code });
    const reason = fatalCloseReason(code);
    if (reason !== null) {
      this.markFatal(reason);
    }
  }

  private markFatal(reason: GatewayFatalReason): void {
    if (this.fatalReason !== null) {
      return;
    }
    this.fatalReason = reason;
    this.options.log.write({ event: 'gateway-fatal', reason });
    if (this.connected) {
      this.options.onFatal(reason);
    }
  }

  private async pause(attempt: number, failure: Error): Promise<void> {
    const delayMs = backoffDelay(this.backoff, attempt);
    this.options.log.write({ event: 'gateway-retry', delayMs, failure: summarizeFailure(failure) });
    await delay(delayMs, undefined, { signal: this.stopping.signal }).catch(() => undefined);
  }
}
