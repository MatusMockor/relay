// @vitest-environment jsdom
import { createDemoChatClient } from '@relay/client/demo';
import { ChatClientProvider } from '@relay/client/react';
import type { ChatConnection } from '@relay/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { slackState } from '../src/features/connect/source-state';
import { SlackConnectionCard } from '../src/features/settings/messenger/SlackConnectionCard';
import { CHAT_SILENT_TEXT } from '../src/features/sources/use-chat-outage';
import { renderHub } from './support/hub-app';
import { resetStores, testQueryClient } from './support/render-app';

const connections = async (): Promise<ChatConnection[]> =>
  (await createDemoChatClient().listConnections()).map((connection, index) =>
    index === 0 ? { ...connection, liveSilent: true } : connection,
  );

describe('Slack that sends no events', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('is a problem of the source with the workspace and the likely cause', async () => {
    expect(slackState(await connections())).toEqual({
      kind: 'problem',
      tone: 'warn',
      label: 'Správy meškajú',
      reason: `Acme Digital: ${CHAT_SILENT_TEXT}`,
    });
    expect(CHAT_SILENT_TEXT).toContain('z tej istej Slack aplikácie');
  });

  it('is explained in the settings of the workspace', async () => {
    const [connection] = await connections();
    expect(connection).toBeDefined();
    render(
      <QueryClientProvider client={testQueryClient()}>
        <ChatClientProvider client={createDemoChatClient()}>
          {connection === undefined ? null : (
            <SlackConnectionCard
              connection={connection}
              onReconnect={() => undefined}
              onDisconnect={() => undefined}
            />
          )}
        </ChatClientProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Správy meškajú')).toBeDefined();
    expect(screen.getByText(CHAT_SILENT_TEXT)).toBeDefined();
  });

  it('is prevented by the guide, which asks for both tokens of one application', async () => {
    renderHub();
    (await screen.findByRole('button', { name: 'Pripojiť Slack' })).click();

    expect(await screen.findByText(/Oba tokeny musia byť z tej istej aplikácie/)).toBeDefined();
  });
});
