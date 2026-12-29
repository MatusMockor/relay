import type { ChatRepositories } from '@relay/engine';
import {
  CHAT_CHANNEL_ID,
  CHAT_INPUT,
  createMemoryChatRepositories,
  FakeChatProvider,
  MemoryChatSecrets,
  remoteConversation,
  remoteMessage,
} from '@relay/engine/testing/chat';
import { type ChatEvent, DEFAULT_DEVICE_SETTINGS, type DeviceSettings } from '@relay/shared/domain';
import { createChatRuntime } from '../../src';
import { DeviceSettingsStore } from '../../src/settings/device-settings-store';
import { ManualTime } from './manual-time';
import { MemoryJsonDocument } from './memory-json-document';
import { createTestLogger } from './memory-log-sink';
import { TestPowerEvents } from './test-power-events';

export const CHAT_ON: DeviceSettings = {
  ...DEFAULT_DEVICE_SETTINGS,
  mode: 'local',
  features: { ...DEFAULT_DEVICE_SETTINGS.features, chat: true },
};

export interface ChatHarnessOptions {
  readonly settings?: DeviceSettings;
  readonly repositories?: ChatRepositories;
}

export const createChatHarness = ({
  settings: initial = CHAT_ON,
  repositories = createMemoryChatRepositories(),
}: ChatHarnessOptions = {}) => {
  const time = new ManualTime('2026-11-15T10:00:00.000Z');
  const provider = new FakeChatProvider(time);
  provider.directory = [
    remoteConversation(),
    remoteConversation({ externalId: 'D1', kind: 'direct', name: 'U2', memberId: 'U2' }),
  ];
  const secrets = new MemoryChatSecrets();
  const settings = new DeviceSettingsStore(new MemoryJsonDocument(initial));
  const power = new TestPowerEvents();
  const { logger, sink } = createTestLogger();
  const runtime = createChatRuntime({
    repositories,
    providers: { get: () => provider },
    secrets,
    settings,
    power,
    timers: time,
    clock: time,
    logger,
  });
  const events: ChatEvent[] = [];
  runtime.hub.subscribe((event) => {
    events.push(event);
  });
  return { time, provider, secrets, settings, power, sink, repositories, runtime, events };
};

export type ChatHarness = ReturnType<typeof createChatHarness>;

export const createConnectedChatHarness = async (): Promise<ChatHarness> => {
  const harness = createChatHarness();
  await harness.runtime.start();
  await harness.runtime.services.connections.connect(CHAT_INPUT);
  await harness.time.advance(0);
  return harness;
};

export const say = ({ provider, time }: ChatHarness, text: string, externalId = 'C1') => {
  const message = remoteMessage(time.now(), { text, externalId });
  provider.messages.push(message);
  return message;
};

export const storedTexts = async ({ repositories }: ChatHarness, id = CHAT_CHANNEL_ID) => {
  const page = await repositories.messages.page({ conversationId: id, before: null, limit: 100 });
  return page.messages.map(({ text }) => text);
};

export const hold = ({ provider }: ChatHarness, method: 'customEmoji' | 'history') => {
  const waiting: { release: () => void } = { release: () => undefined };
  const gate = new Promise<void>((resolve) => {
    waiting.release = resolve;
  });
  provider.gates.set(method, () => gate);
  return waiting;
};

export const switchChat = async ({ settings }: ChatHarness, ...states: readonly boolean[]) => {
  for (const chat of states) {
    await settings.update({ features: { chat } });
  }
};
