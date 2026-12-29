import type { ChatCredentials } from '@relay/shared/domain';
import { type ChatEngine, type ChatTimers, createChatEngine } from '../../../src';
import { ManualClock, MemoryLogger } from '../fakes/infrastructure';
import {
  createMemoryChatRepositories,
  type MemoryChatRepositories,
} from '../memory/memory-chat-repositories';
import { CHAT_ACCOUNT, CHAT_INPUT, CHAT_NOW, remoteConversation } from './chat-fixtures';
import { MemoryChatSecrets, RecordingChatEvents } from './chat-infrastructure';
import { FakeChatProvider } from './fake-chat-provider';

interface PendingTimer {
  readonly dueAt: number;
  readonly callback: () => void;
}

export class ManualChatTimers implements ChatTimers {
  private readonly pending = new Set<PendingTimer>();

  constructor(private readonly clock: ManualClock) {}

  get size(): number {
    return this.pending.size;
  }

  after(delayMs: number, callback: () => void) {
    const timer = { dueAt: this.clock.now().getTime() + delayMs, callback };
    this.pending.add(timer);
    return { cancel: () => void this.pending.delete(timer) };
  }

  async advance(milliseconds: number): Promise<void> {
    this.clock.advance(milliseconds);
    const now = this.clock.now().getTime();
    [...this.pending]
      .filter(({ dueAt }) => dueAt <= now)
      .forEach((timer) => {
        this.pending.delete(timer);
        timer.callback();
      });
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
  }
}

export interface ChatTestEngine extends ChatEngine {
  readonly clock: ManualClock;
  readonly timers: ManualChatTimers;
  readonly provider: FakeChatProvider;
  readonly repositories: MemoryChatRepositories;
  readonly secrets: MemoryChatSecrets;
  readonly events: RecordingChatEvents;
  readonly logger: MemoryLogger;
  connect(credentials?: ChatCredentials): Promise<void>;
}

export const createChatTestEngine = (): ChatTestEngine => {
  const clock = new ManualClock(CHAT_NOW);
  const timers = new ManualChatTimers(clock);
  const provider = new FakeChatProvider(clock);
  const repositories = createMemoryChatRepositories();
  const secrets = new MemoryChatSecrets();
  const events = new RecordingChatEvents();
  const logger = new MemoryLogger();
  provider.directory = [
    remoteConversation(),
    remoteConversation({ externalId: 'D1', kind: 'direct', name: 'U2', memberId: 'U2' }),
  ];
  const engine = createChatEngine({
    repositories,
    providers: { get: () => provider },
    secrets,
    events,
    clock,
    logger,
    timers,
  });
  return {
    ...engine,
    clock,
    timers,
    provider,
    repositories,
    secrets,
    events,
    logger,
    connect: async (credentials = CHAT_INPUT) => {
      await engine.services.connections.connect(credentials);
      await engine.sync.syncMembers(CHAT_ACCOUNT.connectionId);
      await engine.sync.syncConversations(CHAT_ACCOUNT.connectionId);
      events.clear();
    },
  };
};
