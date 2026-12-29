import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import type { ChatConversationId } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AesTestCipher } from './support/aes-test-cipher';
import { type LocalRuntimeHarness, startLocalRuntime } from './support/local-runtime-harness';
import { slackStubProviders } from './support/stub-slack';
import { createTempDir, type TempDir } from './support/temp-dir';

const PATIENCE = { timeout: 10_000, interval: 50 };

const minutesAgo = (minutes: number): string =>
  `${String(Math.floor(Date.now() / 1_000) - minutes * 60)}.000100`;

const said = (minutes: number, text: string) => ({
  type: 'message',
  ts: minutesAgo(minutes),
  user: 'U0OWNER',
  text,
});

describe('local mode chat over unreadable Slack messages', () => {
  let dir: TempDir;
  let slack: SlackStub;
  let harness: LocalRuntimeHarness;
  const cipher = new AesTestCipher();
  const kept = said(30, 'zostáva');
  const damaged = said(20, 'poškodená');

  const start = async () => {
    harness = startLocalRuntime(dir, { cipher, chatProviders: slackStubProviders(slack) });
    await harness.runtime.start();
  };

  const restart = async () => {
    await harness.close();
    await start();
  };

  const services = () => harness.runtime.chat.runtime.services;

  const channelId = (): Promise<ChatConversationId> =>
    vi.waitFor(async () => {
      const [channel] = await services().conversations.list();
      expect(channel).toBeDefined();
      return (channel as NonNullable<typeof channel>).id;
    }, PATIENCE);

  const expectTexts = async (texts: readonly string[]): Promise<void> => {
    const conversationId = await channelId();
    await vi.waitFor(async () => {
      const page = await services().messages.list({ conversationId, before: null, limit: 50 });
      expect(page.messages.map(({ text }) => text)).toEqual(texts);
    }, PATIENCE);
  };

  beforeEach(async () => {
    dir = await createTempDir();
    slack = await startSlackStub();
    slack.conversations.push({ id: 'C1', name: 'vyvoj', is_channel: true, is_member: true });
    slack.messages.set('C1', [kept, damaged]);
    await start();
    await harness.bridge.invoke('settings.device.set', {
      mode: 'local',
      features: { chat: true },
    });
    await harness.bridge.invoke('local.chat.connections.connect', {
      provider: 'slack',
      userToken: slack.self.userToken,
      appToken: slack.self.appToken,
    });
    await expectTexts(['zostáva', 'poškodená']);
  });

  afterEach(async () => {
    await harness.close();
    await slack.close();
    await dir.remove();
  });

  it('keeps a stored message that Slack returns in an unreadable shape', async () => {
    slack.messages.set('C1', [kept, { ...damaged, thread_ts: {} }, said(5, 'nová')]);

    await restart();

    await expectTexts(['zostáva', 'poškodená', 'nová']);
  });

  it('still drops a message that a readable page no longer contains', async () => {
    slack.messages.set('C1', [kept, said(5, 'nová')]);

    await restart();

    await expectTexts(['zostáva', 'nová']);
  });

  it('keeps a message whose optional details are broken up to date', async () => {
    slack.messages.set('C1', [kept, { ...damaged, text: 'opravená', edited: {}, files: 'x' }]);

    await restart();

    await expectTexts(['zostáva', 'opravená']);
  });
});
