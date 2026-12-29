import type { AiMailToolsResolver } from '@relay/engine';
import type { LocalMailToolsServer } from './local-mail-tools-server';

export const chatAwareMailTools =
  (
    server: Pick<LocalMailToolsServer, 'endpoint' | 'chatEndpoint'>,
    chatEnabled: () => Promise<boolean>,
  ): AiMailToolsResolver =>
  async () =>
    (await chatEnabled()) ? server.chatEndpoint : server.endpoint;
