import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { GatewayDispatchEvents } from '@discordjs/core';
import { WebSocketManager, WebSocketShardEvents } from '@discordjs/ws';
import { summarizeFailure, type DiscordLog } from '../log';
import { createGuardedRest } from '../rest/guarded-rest';
import { gatewayDiscoveryRoute } from '../rest/route-policy';
import { DEFAULT_BACKOFF, backoffDelay, type BackoffPolicy } from './backoff';
import {
  GatewayFatalError,
  fatalCloseReason,
  isInvalidToken,
  type GatewayFatalReason,
} from './gateway-failure';

export interface GatewaySessionOptions {
  token: string;
  apiUrl: string;
  log: DiscordLog;
  onInteraction: (payload: unknown) => void;
  onFatal: (reason: GatewayFatalReason) => void;
  backoff?: BackoffPolicy;
}

export class GatewaySession {
  private readonly stopping = new AbortController();
  private manager: WebSocketManager | null = null;
  private fatalReason: GatewayFatalReason | null = null;
  private connected = false;

  constructor(private readonly options: GatewaySessionOptions) {}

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
    await this.manager?.destroy({ reason: 'Agent bridge is stopping' });
  }

  private async tryConnect(): Promise<Error | null> {
    const manager = this.createManager();
    this.manager = manager;
    try {
      await Promise.race([manager.connect(), once(this.stopping.signal, 'abort')]);
      return null;
    } catch (error) {
      if (isInvalidToken(error)) {
        this.markFatal('invalid-token');
      }
      await manager.destroy();
      return error instanceof Error ? error : new Error('Gateway connection failed');
    }
  }

  private createManager(): WebSocketManager {
    const { token, apiUrl, log } = this.options;
    const rest = createGuardedRest({ token, apiUrl, policy: gatewayDiscoveryRoute });
    const manager = new WebSocketManager({ token, rest, intents: 0, shardCount: 1 });
    manager.on(WebSocketShardEvents.Ready, () => {
      log.write({ event: 'gateway-ready' });
    });
    manager.on(WebSocketShardEvents.Resumed, () => {
      log.write({ event: 'gateway-resumed' });
    });
    manager.on(WebSocketShardEvents.SocketError, (error) => {
      log.write({ event: 'gateway-socket-error', failure: summarizeFailure(error) });
    });
    manager.on(WebSocketShardEvents.Error, () => undefined);
    manager.on(WebSocketShardEvents.Closed, (code) => {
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
    const delayMs = backoffDelay(this.options.backoff ?? DEFAULT_BACKOFF, attempt);
    this.options.log.write({
      event: 'gateway-retry',
      delayMs,
      failure: summarizeFailure(failure),
    });
    await delay(delayMs, undefined, { signal: this.stopping.signal }).catch(() => undefined);
  }
}
