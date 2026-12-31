import type { ChatRepositories } from '@relay/engine';
import { type ChatRuntime, createChatRuntime } from '@relay/local-runtime';
import { ChatToolAccess, type ChatToolBackend, engineChatToolBackend } from '@relay/mcp-mail';
import { createChatProviderRegistry } from '@relay/slack-core';
import { ChatNotificationSource } from '../native/chat-notification-source';
import type { LocalRuntimeInput } from './local-runtime-input';
import type { PlatformInfrastructure } from './main-infrastructure';

export interface DesktopChatDeps {
  readonly runtime: LocalRuntimeInput;
  readonly platform: PlatformInfrastructure;
  readonly repositories: ChatRepositories;
}

export interface DesktopChat {
  readonly runtime: ChatRuntime;
  readonly tools: ChatToolBackend;
  readonly notifications: ChatNotificationSource;
  readonly enabled: () => Promise<boolean>;
  readonly offersTools: () => Promise<boolean>;
}

export const createDesktopChat = (deps: DesktopChatDeps): DesktopChat => {
  const { runtime: input, platform, repositories } = deps;
  const runtime = createChatRuntime({
    repositories,
    providers: input.chatProviders ?? createChatProviderRegistry(),
    secrets: platform.chatSecrets,
    settings: platform.deviceSettings,
    power: input.power,
    timers: input.timers,
    clock: input.clock,
    logger: input.logger,
    ...(input.chatCadence === undefined ? {} : { cadence: input.chatCadence }),
  });
  const enabled = () => runtime.gate.isEnabled();
  const access = new ChatToolAccess(repositories, enabled);
  return {
    runtime,
    tools: engineChatToolBackend(runtime.services, enabled),
    notifications: new ChatNotificationSource(repositories),
    enabled,
    offersTools: () => access.hasReadable(),
  };
};
