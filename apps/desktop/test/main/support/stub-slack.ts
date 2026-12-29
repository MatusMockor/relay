import type { SlackStub } from '@relay/config/test-infra';
import type { ChatProviderRegistry } from '@relay/engine';
import { createChatProviderRegistry } from '@relay/slack-core';

export const slackProvidersAt = (
  url: string,
  slacks: readonly SlackStub[],
): ChatProviderRegistry => {
  const socketPorts = slacks.map(({ socket }) => String(socket.port));
  return createChatProviderRegistry({
    slack: {
      network: {
        apiUrl: `${url}/api`,
        isSocketUrl: ({ protocol, port }) => protocol === 'ws:' && socketPorts.includes(port),
        isFileUrl: ({ origin }) => origin === url,
        isRedirectUrl: ({ protocol, hostname }) => protocol === 'http:' && hostname === '127.0.0.1',
      },
      web: { retryDelaysMs: [10, 10], backgroundIntervalMs: 0 },
      socket: {
        helloTimeoutMs: 1_000,
        reconnect: { firstDelayMs: 10, maxDelayMs: 20, stableAfterMs: 0 },
      },
    },
  });
};

export const slackStubProviders = (slack: SlackStub): ChatProviderRegistry =>
  slackProvidersAt(slack.url, [slack]);
