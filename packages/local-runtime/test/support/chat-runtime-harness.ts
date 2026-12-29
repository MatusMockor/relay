import type { ChatRepositories } from '@relay/engine';
import {
  createMemoryChatRepositories,
  FakeChatProvider,
  MemoryChatSecrets,
  remoteConversation,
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
