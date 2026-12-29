import {
  type ChatEngine,
  type ChatProviderRegistry,
  type ChatRepositories,
  type ChatSecretStore,
  type ChatServices,
  type Clock,
  createChatEngine,
  type Logger,
} from '@relay/engine';
import type { ChatConnectionId, ChatEvent } from '@relay/shared/domain';
import { PowerAwareLifecycle } from '../background/power-aware-lifecycle';
import { EventHub } from '../events/event-hub';
import type { PowerEvents } from '../platform/power-events';
import type { Timers } from '../platform/timers';
import { type ChatCadence, DEFAULT_CHAT_CADENCE } from './chat-cadence';
import { ChatConnectionWorker } from './chat-connection-worker';
import { ChatFeatureGate, type ChatFeatureSettings } from './chat-feature-gate';
import { ChatHousekeeping } from './chat-housekeeping';
import { ChatSessionPool } from './chat-session-pool';
import { FeatureAwareChatBackground } from './feature-aware-chat-background';
import { HubChatEventPublisher } from './hub-chat-event-publisher';

export interface ChatRuntimeInput {
  readonly repositories: ChatRepositories;
  readonly providers: ChatProviderRegistry;
  readonly secrets: ChatSecretStore;
  readonly settings: ChatFeatureSettings;
  readonly power: PowerEvents;
  readonly timers: Timers;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly cadence?: Partial<ChatCadence>;
}

export interface ChatRuntime {
  readonly services: ChatServices;
  readonly hub: EventHub<ChatEvent>;
  readonly gate: ChatFeatureGate;
  liveConnections(): ChatConnectionId[];
  start(): Promise<void>;
  close(): Promise<void>;
}

export const createChatRuntime = (input: ChatRuntimeInput): ChatRuntime => {
  const { clock, timers, settings } = input;
  const logger = input.logger.child({ component: 'chat' });
  const cadence = { ...DEFAULT_CHAT_CADENCE, ...input.cadence };
  const hub = new EventHub<ChatEvent>();
  const pool: ChatSessionPool = new ChatSessionPool({
    runnable: () => engine.sync.runnableConnections(),
    createWorker: (connectionId) =>
      new ChatConnectionWorker(connectionId, {
        sync: engine.sync,
        cadence,
        timers,
        clock,
        logger: logger.child({ connectionId }),
      }),
    logger,
  });
  const engine: ChatEngine = createChatEngine({
    repositories: input.repositories,
    providers: input.providers,
    secrets: input.secrets,
    events: new HubChatEventPublisher(hub),
    clock,
    logger,
    timers,
    sessions: pool,
  });
  const housekeeping = new ChatHousekeeping({
    sync: engine.sync,
    intervalMs: cadence.retentionMs,
    stopWaitMs: cadence.stopWaitMs,
    timers,
    logger,
  });
  const lifecycle = new PowerAwareLifecycle([pool, housekeeping], input.power, logger);
  const background = new FeatureAwareChatBackground(settings, lifecycle, engine.sync, logger);
  let unsubscribe: (() => void) | null = null;
  return {
    services: engine.services,
    hub,
    gate: new ChatFeatureGate(settings),
    liveConnections: () => pool.liveConnections(),
    start: async () => {
      unsubscribe ??= hub.subscribe((event) => {
        if (event.type === 'connection.changed') {
          pool.reconcile();
        }
      });
      await background.start();
    },
    close: async () => {
      unsubscribe?.();
      unsubscribe = null;
      await background.stop();
    },
  };
};
