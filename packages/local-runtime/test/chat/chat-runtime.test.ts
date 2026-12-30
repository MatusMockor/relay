import { ChatRateLimitedError, ProviderError, ReauthorizationRequiredError } from '@relay/engine';
import {
  CHAT_ACCOUNT,
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  CHAT_DIRECT_ID,
  CHAT_INPUT,
  remoteConversation,
  remoteMessage,
  tsOf,
} from '@relay/engine/testing/chat';
import { slackConnectionId } from '@relay/shared/domain';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type ChatHarness,
  createChatHarness,
  createConnectedChatHarness,
  say,
  storedTexts,
} from '../support/chat-runtime-harness';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;

const running: ChatHarness[] = [];

const startConnected = async (): Promise<ChatHarness> => {
  const harness = await createConnectedChatHarness();
  running.push(harness);
  return harness;
};

const historyOf = ({ provider }: ChatHarness, externalId: string) =>
  provider.requests('history').filter((request) => {
    expect(request).toHaveProperty('externalId');
    return (request as { externalId: string }).externalId === externalId;
  }).length;

describe('chat runtime', () => {
  afterEach(async () => {
    await Promise.all(running.splice(0).map(({ runtime }) => runtime.close()));
  });

  it('loads the directory, opens one live session and catches up', async () => {
    const harness = createChatHarness();
    running.push(harness);
    say(harness, 'pred pripojením');
    await harness.runtime.start();
    await harness.runtime.services.connections.connect(CHAT_INPUT);
    await harness.time.advance(0);

    expect(harness.runtime.liveConnections()).toEqual([CHAT_CONNECTION_ID]);
    expect(harness.provider.openSessions()).toBe(1);
    expect(await harness.runtime.services.conversations.list()).toHaveLength(2);
    expect(await storedTexts(harness)).toEqual(['pred pripojením']);
  });

  it('runs one session per workspace', async () => {
    const harness = await startConnected();
    const second = slackConnectionId('T2', 'U1');
    harness.provider.account = { ...CHAT_ACCOUNT, connectionId: second, externalWorkspaceId: 'T2' };

    await harness.runtime.services.connections.connect(CHAT_INPUT);
    await harness.time.advance(MINUTE);

    expect(harness.runtime.liveConnections()).toEqual([CHAT_CONNECTION_ID, second]);
    expect(harness.provider.openSessions()).toBe(2);
  });

  it('applies live messages without asking for the history', async () => {
    const harness = await startConnected();
    await harness.time.advance(MINUTE);
    const calls = harness.provider.count('history');
    harness.provider.emit({
      type: 'message',
      change: 'created',
      message: remoteMessage(harness.time.now(), { text: 'naživo' }),
    });
    await harness.time.advance(0);

    expect(await storedTexts(harness)).toEqual(['naživo']);
    expect(harness.provider.count('history')).toBe(calls);
    expect(harness.events).toContainEqual({
      type: 'messages.changed',
      conversationId: CHAT_CHANNEL_ID,
      threadTs: null,
      changes: [{ ts: tsOf(harness.time.now()), kind: 'added' }],
    });
  });

  it('reconnects with a backoff and catches up what was missed', async () => {
    const harness = await startConnected();
    await harness.time.advance(2 * MINUTE);
    harness.provider.dropLive(new ProviderError('Spojenie spadlo'));
    say(harness, 'počas výpadku');
    await harness.time.advance(SECOND);
    const early = harness.provider.openSessions();
    await harness.time.advance(SECOND);

    expect(early).toBe(0);
    expect(harness.provider.openSessions()).toBe(1);
    expect(await storedTexts(harness)).toEqual(['počas výpadku']);
  });

  it('retries a refused first connection and catches up afterwards', async () => {
    const harness = createChatHarness();
    running.push(harness);
    harness.provider.failures.set('openLive', new ProviderError('Výpadok'));
    await harness.runtime.start();
    await harness.runtime.services.connections.connect(CHAT_INPUT);
    await harness.time.advance(0);
    const refused = harness.runtime.liveConnections();
    say(harness, 'počas výpadku');
    harness.provider.failures.delete('openLive');

    await harness.time.advance(10 * SECOND);

    expect(refused).toEqual([]);
    expect(harness.runtime.liveConnections()).toEqual([CHAT_CONNECTION_ID]);
    expect(harness.provider.openSessions()).toBe(1);
    expect(await storedTexts(harness)).toEqual(['počas výpadku']);
  });

  it('catches up when the provider reports a gap', async () => {
    const harness = await startConnected();
    await harness.time.advance(MINUTE);
    say(harness, 'v medzere');
    harness.provider.emit({ type: 'resync' });
    await harness.time.advance(0);

    expect(await storedTexts(harness)).toEqual(['v medzere']);
  });

  it('closes the session for sleep and catches up after waking', async () => {
    const harness = await startConnected();
    harness.power.emitSuspend();
    await harness.time.advance(0);
    const asleep = harness.provider.openSessions();
    const calls = harness.provider.calls.length;
    await harness.time.advance(60 * MINUTE);
    const whileAsleep = harness.provider.calls.length;
    say(harness, 'v noci');
    harness.power.emitResume();
    await harness.time.advance(MINUTE);

    expect(asleep).toBe(0);
    expect(whileAsleep).toBe(calls);
    expect(harness.provider.openSessions()).toBe(1);
    expect(await storedTexts(harness)).toEqual(['v noci']);
  });

  it('polls by activity when the live session is not available', async () => {
    const harness = createChatHarness();
    running.push(harness);
    harness.provider.failures.set('openLive', new ProviderError('Blokovaný WebSocket'));
    say(harness, 'súkromná', 'D1');
    await harness.runtime.start();
    await harness.runtime.services.connections.connect(CHAT_INPUT);
    await harness.time.advance(MINUTE);
    const direct = historyOf(harness, 'D1');
    const channel = historyOf(harness, 'C1');

    await harness.time.advance(10 * MINUTE);

    expect(historyOf(harness, 'D1') - direct).toBeGreaterThanOrEqual(15);
    expect(historyOf(harness, 'D1') - direct).toBeLessThanOrEqual(20);
    expect(historyOf(harness, 'C1') - channel).toBe(0);
  });

  it('polls only slowly while the live session works', async () => {
    const harness = await startConnected();
    say(harness, 'súkromná', 'D1');
    await harness.time.advance(MINUTE);
    const before = harness.provider.count('history');

    await harness.time.advance(30 * MINUTE);

    expect(harness.provider.count('history') - before).toBeLessThanOrEqual(6);
  });

  it('polls an opened conversation at once', async () => {
    const harness = await startConnected();
    await harness.time.advance(2 * MINUTE);
    say(harness, 'prehliadnutá');

    await harness.runtime.services.messages.list({
      conversationId: CHAT_CHANNEL_ID,
      before: null,
      limit: 50,
    });
    await harness.time.advance(0);

    expect(await storedTexts(harness)).toEqual(['prehliadnutá']);
  });

  it('stays within the call budget while catching up many conversations', async () => {
    const harness = createChatHarness();
    running.push(harness);
    harness.provider.directory = Array.from({ length: 170 }, (_, index) =>
      remoteConversation({ externalId: `C${String(index)}`, name: `kanal-${String(index)}` }),
    );
    await harness.runtime.start();
    await harness.runtime.services.connections.connect(CHAT_INPUT);
    const perMinute: number[] = [];
    for (let minute = 0; minute < 5; minute += 1) {
      const before = harness.provider.count('history');
      await harness.time.advance(MINUTE);
      perMinute.push(harness.provider.count('history') - before);
    }

    expect(Math.max(...perMinute)).toBeLessThanOrEqual(50);
    expect(harness.provider.count('history')).toBe(170);
  });

  it('waits as long as the provider asks after a rate limit', async () => {
    const harness = createChatHarness();
    running.push(harness);
    harness.provider.failures.set('history', new ChatRateLimitedError('Pomaly', 90 * SECOND));
    await harness.runtime.start();
    await harness.runtime.services.connections.connect(CHAT_INPUT);
    await harness.time.advance(80 * SECOND);
    const limited = harness.provider.count('history');
    harness.provider.failures.clear();
    await harness.time.advance(30 * SECOND);

    expect(limited).toBe(1);
    expect(harness.provider.count('history')).toBe(3);
  });

  it('stops on a revoked token and starts again with a new one', async () => {
    const harness = await startConnected();
    harness.provider.dropLive(new ReauthorizationRequiredError('Token je zrušený'));
    await harness.time.advance(0);
    const calls = harness.provider.calls.length;
    await harness.time.advance(120 * MINUTE);
    const afterwards = harness.provider.calls.length;
    const [failed] = await harness.runtime.services.connections.list();

    await harness.runtime.services.connections.connect({
      ...CHAT_INPUT,
      userToken: 'xoxp-test-2',
    });
    await harness.time.advance(0);

    expect(failed).toMatchObject({ status: 'error', lastError: 'Token je zrušený' });
    expect(afterwards).toBe(calls);
    expect(harness.runtime.liveConnections()).toEqual([CHAT_CONNECTION_ID]);
    expect(harness.provider.requests('openLive').at(-1)).toMatchObject({
      userToken: 'xoxp-test-2',
    });
  });

  it('starts a picked conversation right away', async () => {
    const harness = await startConnected();
    const { connections, conversations } = harness.runtime.services;
    await connections.update({ id: CHAT_CONNECTION_ID, showAll: false });
    say(harness, 'vybraná', 'D1');
    await harness.time.advance(0);
    const before = await storedTexts(harness, CHAT_DIRECT_ID);

    await conversations.setVisible({ id: CHAT_DIRECT_ID, visible: true });
    await harness.time.advance(0);

    expect(before).toEqual([]);
    expect(await storedTexts(harness, CHAT_DIRECT_ID)).toEqual(['vybraná']);
  });

  it('prunes old messages in the background', async () => {
    const harness = await startConnected();
    harness.provider.emit({
      type: 'message',
      change: 'created',
      message: remoteMessage(harness.time.now(), { text: 'dočasná' }),
    });
    await harness.time.advance(0);
    const before = await storedTexts(harness);
    harness.power.emitSuspend();
    await harness.time.advance(31 * 24 * 60 * MINUTE);
    harness.power.emitResume();
    await harness.time.advance(0);

    expect(before).toEqual(['dočasná']);
    expect(await storedTexts(harness)).toEqual([]);
  });

  it('never logs the tokens', async () => {
    const harness = await startConnected();
    harness.provider.dropLive(new ProviderError('Spojenie spadlo'));
    harness.provider.failures.set('history', new ProviderError('Výpadok'));
    await harness.time.advance(10 * MINUTE);

    const logged = JSON.stringify(harness.sink.records);
    expect(harness.sink.records.length).toBeGreaterThan(0);
    expect(logged).not.toContain('xoxp-');
    expect(logged).not.toContain('xapp-');
  });
});
