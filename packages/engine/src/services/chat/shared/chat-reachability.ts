import type { ChatConnectionId } from '@relay/shared/domain';
import type { ChatDeps } from '../../../ports/chat';
import { ChatLossWatch } from './chat-loss-watch';
import { ChatSilenceWatch } from './chat-silence-watch';
import type { ChatTimerHandle, ChatTimers } from './chat-timers';

export const CHAT_LOST_AFTER_MS = 1_000;
export const CHAT_LIVE_LOST_AFTER_MS = 20_000;
export const CHAT_RETRY_MS = 10_000;

export type ChatReachabilityProbe = (id: ChatConnectionId) => Promise<unknown>;

export class ChatReachability {
  readonly silence: ChatSilenceWatch;
  private readonly answers: ChatLossWatch;
  private readonly live: ChatLossWatch;
  private readonly retries = new Map<ChatConnectionId, ChatTimerHandle>();
  private probe: ChatReachabilityProbe = () => Promise.resolve();

  constructor(
    private readonly deps: Pick<ChatDeps, 'events' | 'logger' | 'clock'>,
    private readonly timers: ChatTimers,
  ) {
    const announce = (id: ChatConnectionId) => {
      this.announce(id);
    };
    this.silence = new ChatSilenceWatch(deps.clock, announce);
    this.answers = new ChatLossWatch(timers, {
      lostAfterMs: CHAT_LOST_AFTER_MS,
      onLost: (id) => {
        this.announce(id);
        this.retryLater(id);
      },
      onFound: announce,
    });
    this.live = new ChatLossWatch(timers, {
      lostAfterMs: CHAT_LIVE_LOST_AFTER_MS,
      onLost: announce,
      onFound: announce,
    });
  }

  probeWith(probe: ChatReachabilityProbe): void {
    this.probe = probe;
  }

  isLost(id: ChatConnectionId): boolean {
    return this.answers.has(id);
  }

  isLiveLost(id: ChatConnectionId): boolean {
    return this.live.has(id);
  }

  lost(id: ChatConnectionId): void {
    this.answers.report(id);
  }

  reached(id: ChatConnectionId): void {
    this.cancelRetry(id);
    this.answers.settle(id);
  }

  liveLost(id: ChatConnectionId): void {
    this.live.report(id);
  }

  liveReached(id: ChatConnectionId): void {
    this.live.settle(id);
  }

  renew(id: ChatConnectionId): void {
    this.silence.forget(id);
  }

  forget(id: ChatConnectionId): void {
    this.cancelRetry(id);
    this.answers.forget(id);
    this.live.forget(id);
    this.silence.forget(id);
  }

  clear(): void {
    [...this.retries.keys()].forEach((id) => {
      this.cancelRetry(id);
    });
    this.answers.clear();
    this.live.clear();
    this.silence.clear();
  }

  private retryLater(id: ChatConnectionId): void {
    if (!this.answers.has(id) || this.retries.has(id)) {
      return;
    }
    const timer = this.timers.after(CHAT_RETRY_MS, () => {
      this.retries.delete(id);
      void this.probe(id)
        .catch(() => undefined)
        .then(() => {
          this.retryLater(id);
        });
    });
    this.retries.set(id, timer);
  }

  private cancelRetry(id: ChatConnectionId): void {
    this.retries.get(id)?.cancel();
    this.retries.delete(id);
  }

  private announce(connectionId: ChatConnectionId): void {
    this.deps.events
      .publish({ type: 'connection.changed', connectionId })
      .catch((error: unknown) => {
        this.deps.logger.warn('Failed to announce the chat reachability', { connectionId, error });
      });
  }
}
