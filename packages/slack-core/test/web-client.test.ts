import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import {
  ChatRateLimitedError,
  DeliveryUncertainError,
  ForbiddenError,
  ProviderError,
  ReauthorizationRequiredError,
  ValidationError,
} from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SLACK_METHODS, type SlackMethod } from '../src/api/slack-methods';
import { channel, slackMessage, tokensOf, webClientFor } from './support/slack';

const errorOf = async (promise: Promise<unknown>): Promise<Error> => {
  const outcome = await promise.then(
    () => null,
    (error: unknown) => error,
  );
  expect(outcome).toBeInstanceOf(Error);
  return outcome as Error;
};

describe('SlackWebClient', () => {
  let stub: SlackStub;

  beforeEach(async () => {
    stub = await startSlackStub();
    stub.conversations.push(channel('C1', 'general'));
  });

  afterEach(async () => {
    await stub.close();
  });

  it('refuses a method outside the allowlist before any request', async () => {
    const client = webClientFor(stub);
    const method = 'conversations.archive' as SlackMethod;

    await expect(client.call(tokensOf(stub), method)).rejects.toThrow(ValidationError);
    expect(stub.requests).toEqual([]);
  });

  it('sends the token only in the header and the app token only to its own method', async () => {
    const client = webClientFor(stub);

    await client.call(tokensOf(stub), 'conversations.history', { channel: 'C1', cursor: null });
    await client.call(tokensOf(stub), 'apps.connections.open');

    expect(stub.requests.map(({ authorization, params }) => ({ authorization, params }))).toEqual([
      { authorization: `Bearer ${stub.self.userToken}`, params: { channel: 'C1' } },
      { authorization: `Bearer ${stub.self.appToken}`, params: {} },
    ]);
  });

  it('sends nothing after it is halted, not even a waiting retry', async () => {
    const client = webClientFor(stub, { retryDelaysMs: [500, 500] });
    stub.failNext('conversations.history', { status: 503 });
    stub.failNext('conversations.info', 'hang');
    stub.failNext('users.info', { status: 429, headers: { 'retry-after': '1' } });
    const waiting = [
      client.call(tokensOf(stub), 'conversations.history', { channel: 'C1' }),
      client.call(tokensOf(stub), 'conversations.info', { channel: 'C1' }),
      client.call(tokensOf(stub), 'users.info', { user: 'U0OWNER' }),
    ].map(errorOf);
    await vi.waitFor(() => {
      expect(stub.requests).toHaveLength(3);
    });

    client.halt();
    await Promise.all(waiting);
    await errorOf(client.call(tokensOf(stub), 'conversations.history', { channel: 'C1' }));
    expect(stub.requests).toHaveLength(3);

    client.resume();
    await client.call(tokensOf(stub), 'conversations.history', { channel: 'C1' });
    expect(stub.requests).toHaveLength(4);
  });

  it('waits for Retry-After on the limited method while other methods continue', async () => {
    const client = webClientFor(stub);
    stub.failNext('conversations.history', { status: 429, headers: { 'retry-after': '1' } });
    const startedAt = Date.now();

    const limited = client.call(tokensOf(stub), 'conversations.history', { channel: 'C1' });
    await client.call(tokensOf(stub), 'emoji.list');
    expect(Date.now() - startedAt).toBeLessThan(800);
    await limited;

    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(950);
    expect(stub.requestsTo('conversations.history')).toHaveLength(2);
  });

  it('keeps the pause of one workspace away from another one', async () => {
    const other = await startSlackStub();
    const client = webClientFor(stub);
    stub.failNext('emoji.list', { status: 429, headers: { 'retry-after': '1' } });
    const startedAt = Date.now();

    const limited = client.call(tokensOf(stub), 'emoji.list');
    const foreign = { ...tokensOf(stub), userToken: 'xoxp-other' };
    await expect(client.call(foreign, 'emoji.list')).rejects.toThrow(ReauthorizationRequiredError);
    expect(Date.now() - startedAt).toBeLessThan(800);
    await limited;
    await other.close();
  });

  it('gives up with a typed error after repeated limits', async () => {
    const client = webClientFor(stub);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      stub.failNext('emoji.list', { status: 429, headers: { 'retry-after': '0' } });
    }

    await expect(client.call(tokensOf(stub), 'emoji.list')).rejects.toThrow(ChatRateLimitedError);
    expect(stub.requestsTo('emoji.list')).toHaveLength(4);
  });

  it('runs a user action before queued background work', async () => {
    const client = webClientFor(stub, { backgroundIntervalMs: 100 });
    const history = (oldest: string, priority: 'user' | 'background') =>
      client.call(tokensOf(stub), 'conversations.history', { channel: 'C1', oldest }, { priority });

    await Promise.all([
      history('1', 'background'),
      history('2', 'background'),
      history('3', 'background'),
      history('4', 'user'),
    ]);

    const order = stub.requestsTo('conversations.history').map(({ params }) => params.oldest);
    expect(order.indexOf('4')).toBeLessThan(order.indexOf('2'));
    expect(order.filter((oldest) => oldest !== '4')).toEqual(['1', '2', '3']);
  });

  it('retries a read after a server failure', async () => {
    const client = webClientFor(stub);
    stub.messages.set('C1', [slackMessage(1)]);
    stub.failNext('conversations.history', { status: 503 });
    stub.failNext('conversations.history', 'lostReply');

    const page = await client.call(tokensOf(stub), 'conversations.history', { channel: 'C1' });

    expect(page.messages).toHaveLength(1);
    expect(stub.requestsTo('conversations.history')).toHaveLength(3);
  });

  it.each([
    ['a lost reply', 'lostReply'],
    ['a timeout', 'hang'],
    ['a server error', { status: 502 }],
    ['an unreadable reply', { status: 200, body: '<html>' }],
    ['an unexpected reply', { status: 200, body: { ok: true } }],
    ['an internal Slack error', { status: 200, body: { ok: false, error: 'internal_error' } }],
  ] as const)('reports a sent message as uncertain after %s, once', async (_name, failure) => {
    const client = webClientFor(stub, { timeoutMs: 200 });
    stub.failNext('chat.postMessage', failure);

    await expect(
      client.call(tokensOf(stub), 'chat.postMessage', { channel: 'C1', text: 'Ahoj' }),
    ).rejects.toThrow(DeliveryUncertainError);
    expect(stub.requestsTo('chat.postMessage')).toHaveLength(1);
  });

  it('never repeats or delays a message that hit the limit', async () => {
    const client = webClientFor(stub);
    const send = () =>
      client.call(tokensOf(stub), 'chat.postMessage', { channel: 'C1', text: 'Ahoj' });
    stub.failNext('chat.postMessage', { status: 429, headers: { 'retry-after': '30' } });

    await expect(send()).rejects.toThrow(ChatRateLimitedError);
    await expect(send()).rejects.toThrow(ChatRateLimitedError);
    expect(stub.requestsTo('chat.postMessage')).toHaveLength(1);
  });

  it('leaves a second between messages in a channel without holding up other channels', async () => {
    stub.conversations.push(channel('C2', 'random'));
    const client = webClientFor(stub, {
      sendPace: SLACK_METHODS['chat.postMessage'].pace ?? undefined,
    });
    const send = (id: string, text: string) =>
      client.call(tokensOf(stub), 'chat.postMessage', { channel: id, text });

    await Promise.all([send('C1', 'prvá'), send('C1', 'druhá'), send('C2', 'inde')]);

    const sent = stub.requestsTo('chat.postMessage');
    const at = (text: string) => sent.find(({ params }) => params.text === text)?.at ?? 0;
    expect(sent.map(({ params }) => params.text)).toEqual(['prvá', 'inde', 'druhá']);
    expect(at('druhá') - at('prvá')).toBeGreaterThanOrEqual(995);
    expect(at('inde') - at('prvá')).toBeGreaterThanOrEqual(195);
    expect(at('inde') - at('prvá')).toBeLessThan(900);
  });

  it('keeps the pace between messages sent one after another', async () => {
    const pace = { channelIntervalMs: 300, workspaceIntervalMs: 0 };
    const client = webClientFor(stub, { sendPace: pace });
    const send = (text: string) =>
      client.call(tokensOf(stub), 'chat.postMessage', { channel: 'C1', text });

    await send('prvá');
    await send('druhá');

    const [first, second] = stub.requestsTo('chat.postMessage').map(({ at }) => at);
    expect((second ?? 0) - (first ?? 0)).toBeGreaterThanOrEqual(295);
  });

  it('knows that a message was not sent when no connection was made', async () => {
    const client = webClientFor(stub);
    await stub.close();

    const error = await errorOf(
      client.call(tokensOf(stub), 'chat.postMessage', { channel: 'C1', text: 'Ahoj' }),
    );

    expect(error).toBeInstanceOf(ProviderError);
    expect(error).not.toBeInstanceOf(DeliveryUncertainError);
    stub = await startSlackStub();
  });

  it('drops queued work when the caller aborts', async () => {
    const client = webClientFor(stub, { backgroundIntervalMs: 5000 });
    const controller = new AbortController();
    const call = () =>
      client.call(
        tokensOf(stub),
        'emoji.list',
        {},
        { priority: 'background', signal: controller.signal },
      );
    await call();
    const queued = call();
    controller.abort();

    await expect(queued).rejects.toThrow();
    expect(stub.requestsTo('emoji.list')).toHaveLength(1);
  });

  it('maps Slack errors to typed errors without leaking the token', async () => {
    const client = webClientFor(stub);
    stub.failNext('emoji.list', {
      status: 200,
      body: { ok: false, error: 'missing_scope', needed: 'emoji:read' },
    });
    const forbidden = await errorOf(client.call(tokensOf(stub), 'emoji.list'));
    const rejected = await errorOf(
      client.call({ ...tokensOf(stub), userToken: 'xoxp-secret' }, 'emoji.list'),
    );
    stub.failNext('emoji.list', { status: 200, body: { ok: false, error: 'xoxp-echo <b>' } });
    const unknown = await errorOf(client.call(tokensOf(stub), 'emoji.list'));

    expect(forbidden).toBeInstanceOf(ForbiddenError);
    expect(rejected).toBeInstanceOf(ReauthorizationRequiredError);
    for (const error of [forbidden, rejected, unknown]) {
      expect(`${error.stack ?? ''}${String(error.cause)}`).not.toContain('xoxp-');
    }
  });

  it('names the scope that a token is missing', async () => {
    const client = webClientFor(stub);
    const missing = (needed?: string) => ({
      status: 200,
      body: { ok: false, error: 'missing_scope', needed },
    });
    stub.failNext('emoji.list', missing('emoji:read'));
    const user = await errorOf(client.call(tokensOf(stub), 'emoji.list'));
    stub.failNext('apps.connections.open', missing('connections:write'));
    const app = await errorOf(client.call(tokensOf(stub), 'apps.connections.open'));
    stub.failNext('emoji.list', missing('xoxp-echo-1'));
    const echoed = await errorOf(client.call(tokensOf(stub), 'emoji.list'));
    stub.failNext('emoji.list', missing());
    const unnamed = await errorOf(client.call(tokensOf(stub), 'emoji.list'));

    expect(user).toBeInstanceOf(ForbiddenError);
    expect(user.message).toBe(
      'Slack tokenu chýba oprávnenie emoji:read. Pridaj ho v nastavení svojej Slack aplikácie a nainštaluj ju znova.',
    );
    expect(app.message).toContain('Tokenu aplikácie chýba oprávnenie connections:write.');
    expect(echoed.message).toContain('Slack tokenu chýba potrebné oprávnenie.');
    expect(unnamed.message).toBe(echoed.message);
  });

  it('does not follow a redirect of the API', async () => {
    const client = webClientFor(stub);
    const location = `${stub.url}/files/other`;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      stub.failNext('emoji.list', { status: 302, headers: { location } });
    }

    await expect(client.call(tokensOf(stub), 'emoji.list')).rejects.toThrow(ProviderError);
    expect(stub.fileRequests).toEqual([]);
  });
});
