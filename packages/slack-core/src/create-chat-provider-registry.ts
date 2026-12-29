import type { ChatProviderRegistry } from '@relay/engine';
import { SlackChatProvider, type SlackChatProviderOptions } from './provider/slack-chat-provider';
import { StaticChatProviderRegistry } from './provider/static-chat-provider-registry';

export interface ChatProviderRegistryOptions {
  readonly slack?: SlackChatProviderOptions;
}

export const createChatProviderRegistry = (
  options: ChatProviderRegistryOptions = {},
): ChatProviderRegistry => new StaticChatProviderRegistry([new SlackChatProvider(options.slack)]);
