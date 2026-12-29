import type { SlackStub } from '@relay/config/test-infra';
import type { ChatProviderRegistry } from '@relay/engine';
import { createChatProviderRegistry } from '@relay/slack-core';

export const slackStubProviders = (slack: SlackStub): ChatProviderRegistry =>
  createChatProviderRegistry({
    slack: {
      network: {
        apiUrl: slack.apiUrl,
        isSocketUrl: (url) => url.protocol === 'ws:' && url.port === String(slack.socket.port),
        isFileUrl: (url) => url.origin === slack.url,
        isRedirectUrl: (url) => url.protocol === 'http:' && url.hostname === '127.0.0.1',
      },
      web: { retryDelaysMs: [10, 10], backgroundIntervalMs: 0 },
      socket: {
        helloTimeoutMs: 1_000,
        reconnect: { firstDelayMs: 10, maxDelayMs: 20, stableAfterMs: 0 },
      },
    },
  });
