import type { ChatSync, Logger } from '@relay/engine';
import type { ChatConnectionId } from '@relay/shared/domain';
import { PeriodicRunner } from '../background/periodic-runner';
import type { Timers } from '../platform/timers';
import type { ChatCadence } from './chat-cadence';

export interface ChatDirectoryRefresherDeps {
  readonly connectionId: ChatConnectionId;
  readonly sync: ChatSync;
  readonly onRefreshed: () => void;
  readonly cadence: ChatCadence;
  readonly timers: Timers;
  readonly logger: Logger;
}

export class ChatDirectoryRefresher {
  private readonly people: PeriodicRunner;
  private readonly conversations: PeriodicRunner;
  private readonly lifetime = new AbortController();

  constructor(private readonly deps: ChatDirectoryRefresherDeps) {
    const { connectionId, sync, cadence, onRefreshed } = deps;
    const { signal } = this.lifetime;
    this.people = this.runner('people', cadence.peopleMs, async () => {
      await sync.syncMembers(connectionId, signal);
      await sync.syncEmoji(connectionId, signal);
    });
    this.conversations = this.runner('conversations', cadence.directoryMs, async () => {
      await sync.syncConversations(connectionId, signal);
      onRefreshed();
    });
  }

  async start(): Promise<void> {
    this.people.start(this.deps.cadence.peopleMs);
    await this.people.trigger();
    if (this.isStopped()) {
      return;
    }
    this.conversations.start(this.deps.cadence.directoryMs);
    await this.conversations.trigger();
  }

  async stop(): Promise<void> {
    this.lifetime.abort();
    this.people.stop();
    this.conversations.stop();
    await Promise.all([this.people.idle(), this.conversations.idle()]);
  }

  refreshConversations(): void {
    if (!this.conversations.isActive) {
      return;
    }
    void this.conversations.trigger();
  }

  private isStopped(): boolean {
    return this.lifetime.signal.aborted;
  }

  private runner(name: string, intervalMs: number, task: () => Promise<void>): PeriodicRunner {
    const runner: PeriodicRunner = new PeriodicRunner(
      async () => {
        await task();
        runner.setInterval(intervalMs);
      },
      intervalMs,
      this.deps.timers,
      (error) => {
        if (this.isStopped()) {
          return;
        }
        this.deps.logger.warn('Failed to refresh the chat directory', { directory: name, error });
        runner.setInterval(this.deps.cadence.directoryRetryMs);
      },
    );
    return runner;
  }
}
