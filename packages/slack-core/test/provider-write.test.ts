import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import {
  DeliveryUncertainError,
  ForbiddenError,
  NotFoundError,
  ProviderError,
  ReauthorizationRequiredError,
  ValidationError,
} from '@relay/engine';
import type { ChatCredentials } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createChatProviderRegistry } from '../src';
import { accessOf, channel, providerFor, slackMessage, slackTs, slackUser } from './support/slack';

describe('SlackChatProvider verification', () => {
  let stub: SlackStub;

  beforeEach(async () => {
    stub = await startSlackStub();
  });

  afterEach(async () => {
    await stub.close();
  });

  it('is registered for Slack', () => {
    expect(createChatProviderRegistry().get('slack')?.kind).toBe('slack');
  });

  it('verifies both tokens and describes the account', async () => {
    stub.team.icon = 'https://icons.slack.test/acme.png';

    expect(await providerFor(stub).verify(accessOf(stub).credentials)).toEqual({
      connectionId: 'slack_T0ACME_U0OWNER',
      externalWorkspaceId: 'T0ACME',
      workspaceName: 'Acme',
      workspaceUrl: 'https://acme.slack.test/',
      workspaceIconUrl: 'https://icons.slack.test/acme.png',
      selfMemberId: 'U0OWNER',
      selfName: 'Olívia',
      canWrite: true,
    });
    expect(stub.requestsTo('apps.connections.open')).toHaveLength(1);
  });

  it('reports a read-only token and survives missing optional scopes', async () => {
    stub.self.scopes.splice(0, stub.self.scopes.length, 'channels:read', 'chat:writer');
    const missing = { status: 200, body: { ok: false, error: 'missing_scope' } };
    stub.failNext('team.info', missing);
    stub.failNext('users.info', missing);

    expect(await providerFor(stub).verify(accessOf(stub).credentials)).toMatchObject({
      canWrite: false,
      workspaceIconUrl: null,
      selfName: 'owner',
    });
  });

  it('fails when the token is revoked during verification', async () => {
    stub.failNext('users.info', { status: 200, body: { ok: false, error: 'token_revoked' } });

    await expect(providerFor(stub).verify(accessOf(stub).credentials)).rejects.toThrow(
      ReauthorizationRequiredError,
    );
  });

  it.each([
    { userToken: 'xoxc-browser', appToken: 'xapp-1' },
    { userToken: 'xoxb-bot', appToken: 'xapp-1' },
    { userToken: 'xoxp-user', appToken: 'xoxp-user' },
  ])('refuses the wrong kind of token without a request %#', async (tokens) => {
    const credentials: ChatCredentials = { provider: 'slack', ...tokens };

    await expect(providerFor(stub).verify(credentials)).rejects.toThrow(ValidationError);
    expect(stub.requests).toEqual([]);
  });

  it('refuses a rejected app token', async () => {
    const credentials = { ...accessOf(stub).credentials, appToken: 'xapp-other' };

    await expect(providerFor(stub).verify(credentials)).rejects.toThrow(
      ReauthorizationRequiredError,
    );
  });
});

describe('SlackChatProvider writing', () => {
  let stub: SlackStub;
  const target = { externalId: 'C1', ts: slackTs(1), threadTs: null };
  const draft = { externalId: 'C1', threadTs: null, text: 'Ahoj', alsoInChannel: false };

  beforeEach(async () => {
    stub = await startSlackStub();
    stub.users.push(slackUser('U1ALICE', 'Alica'));
    stub.conversations.push(channel('C1', 'general'));
    stub.messages.set('C1', [slackMessage(1, { user: 'U0OWNER' }), slackMessage(2)]);
  });

  afterEach(async () => {
    await stub.close();
  });

  it('sends text that can mention a person but never a whole channel', async () => {
    const message = await providerFor(stub).send(accessOf(stub), {
      ...draft,
      text: '<!channel> <!here> <!subteam^S1> a < b & c',
    });

    expect(stub.notifiedTexts).toEqual([]);
    expect(message).toMatchObject({
      externalId: 'C1',
      threadTs: null,
      authorId: 'U0OWNER',
      authorName: 'Olívia',
      text: '<!channel> <!here> <!subteam^S1> a < b & c',
      mentionsSelf: false,
    });
    expect(Object.keys(stub.requestsTo('chat.postMessage')[0]?.params ?? {}).sort()).toEqual([
      'channel',
      'text',
    ]);

    const mention = await providerFor(stub).send(accessOf(stub), { ...draft, text: '<@U1ALICE>' });
    expect(stub.notifiedTexts).toEqual(['<@U1ALICE>']);
    expect(mention.text).toBe('@Alica');
  });

  it('replies in a thread and can show the reply in the channel', async () => {
    const provider = providerFor(stub);
    const reply = { ...draft, threadTs: slackTs(1) };

    const quiet = await provider.send(accessOf(stub), reply);
    const shown = await provider.send(accessOf(stub), { ...reply, alsoInChannel: true });

    expect([quiet, shown].map(({ threadTs, alsoInChannel }) => [threadTs, alsoInChannel])).toEqual([
      [slackTs(1), false],
      [slackTs(1), true],
    ]);
  });

  it('confirms a message even when Slack returns no usable copy of it', async () => {
    stub.failNext('chat.postMessage', {
      status: 200,
      body: { ok: true, channel: 'C1', ts: slackTs(9), message: null },
    });

    expect(await providerFor(stub).send(accessOf(stub), draft)).toMatchObject({
      ts: slackTs(9),
      text: 'Ahoj',
      authorId: 'U0OWNER',
    });
  });

  it('sends once and reports a lost reply as uncertain', async () => {
    stub.failNext('chat.postMessage', 'lostReply');

    await expect(providerFor(stub).send(accessOf(stub), draft)).rejects.toThrow(
      DeliveryUncertainError,
    );
    expect(stub.messages.get('C1')).toHaveLength(3);
  });

  it('edits only the own message and keeps the text escaped', async () => {
    const provider = providerFor(stub);

    const edited = await provider.edit(accessOf(stub), { ...target, text: '<!channel>' });

    expect(edited).toMatchObject({ ts: slackTs(1), text: '<!channel>' });
    expect(edited.editedAt).not.toBeNull();
    expect(stub.notifiedTexts).toEqual([]);
    expect(stub.requestsTo('chat.update')[0]?.params.parse).toBe('none');
    await expect(
      provider.edit(accessOf(stub), { ...target, ts: slackTs(2), text: 'x' }),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      provider.edit(accessOf(stub), { ...target, ts: slackTs(8), text: 'x' }),
    ).rejects.toThrow(NotFoundError);
    expect(stub.requestsTo('chat.update')).toHaveLength(1);
  });

  it('removes only the own message and accepts one that is already gone', async () => {
    const provider = providerFor(stub);

    await expect(provider.remove(accessOf(stub), { ...target, ts: slackTs(2) })).rejects.toThrow(
      ForbiddenError,
    );
    stub.failNext('chat.delete', 'lostReply');
    await provider.remove(accessOf(stub), target);
    await provider.remove(accessOf(stub), target);

    expect(stub.messages.get('C1')?.map(({ ts }) => ts)).toEqual([slackTs(2)]);
  });

  it('does not report an unreadable message as removed', async () => {
    stub.messages.set('C1', [slackMessage(1, { user: 'U0OWNER' })]);
    stub.failNext('conversations.history', {
      status: 200,
      body: { ok: true, messages: [{ ...slackMessage(1), ts: 'nonsense' }] },
    });

    await expect(providerFor(stub).remove(accessOf(stub), target)).rejects.toThrow(ProviderError);
    expect(stub.messages.get('C1')).toHaveLength(1);
  });

  describe('replies in a thread', () => {
    const reply = { externalId: 'C1', ts: slackTs(4), threadTs: slackTs(1) };
    const foreign = { ...reply, ts: slackTs(5) };

    beforeEach(() => {
      const thread = { thread_ts: slackTs(1) };
      stub.messages.set('C1', [
        slackMessage(1, thread),
        slackMessage(3, { ...thread, user: 'U0OWNER' }),
        slackMessage(4, { ...thread, user: 'U0OWNER' }),
        slackMessage(5, thread),
      ]);
    });

    it('edits and removes the exact reply found through its parent', async () => {
      const provider = providerFor(stub);

      const edited = await provider.edit(accessOf(stub), { ...reply, text: 'Oprava' });
      await provider.remove(accessOf(stub), reply);

      expect(edited).toMatchObject({ ts: slackTs(4), threadTs: slackTs(1), text: 'Oprava' });
      expect(stub.messages.get('C1')?.map(({ ts }) => ts)).toEqual([
        slackTs(1),
        slackTs(3),
        slackTs(5),
      ]);
      const lookups = stub.requestsTo('conversations.replies').map(({ params }) => params);
      expect(lookups).toHaveLength(2);
      lookups.forEach((params) => {
        expect(params).toMatchObject({
          ts: slackTs(1),
          oldest: slackTs(4),
          latest: slackTs(4),
          inclusive: 'true',
        });
      });
    });

    it('finds the reply when Slack returns it after the parent on another page', async () => {
      stub.pageSize = 1;

      await providerFor(stub).remove(accessOf(stub), reply);

      expect(stub.requestsTo('chat.delete')).toHaveLength(1);
    });

    it('refuses a reply of somebody else', async () => {
      const provider = providerFor(stub);

      await expect(provider.remove(accessOf(stub), foreign)).rejects.toThrow(ForbiddenError);
      await expect(provider.edit(accessOf(stub), { ...foreign, text: 'x' })).rejects.toThrow(
        ForbiddenError,
      );
      expect(stub.requestsTo('chat.delete')).toEqual([]);
      expect(stub.requestsTo('chat.update')).toEqual([]);
    });

    it('does not take a missing thread for a removed reply', async () => {
      const lost = { status: 200, body: { ok: false, error: 'thread_not_found' } };
      stub.failNext('conversations.replies', lost);

      await expect(providerFor(stub).remove(accessOf(stub), reply)).rejects.toThrow(NotFoundError);

      expect(stub.requestsTo('chat.delete')).toEqual([]);
      expect(stub.messages.get('C1')).toHaveLength(4);
    });

    it('accepts a reply that its thread no longer has', async () => {
      const provider = providerFor(stub);

      await provider.remove(accessOf(stub), reply);
      await provider.remove(accessOf(stub), reply);

      expect(stub.requestsTo('chat.delete')).toHaveLength(1);
    });
  });

  it('treats a repeated reaction as done', async () => {
    const provider = providerFor(stub);
    const reaction = { ...target, name: 'wave::skin-tone-3' };

    await provider.react(accessOf(stub), { ...reaction, active: true });
    await provider.react(accessOf(stub), { ...reaction, active: true });
    expect(stub.messages.get('C1')?.[0]?.reactions).toHaveLength(1);
    await provider.react(accessOf(stub), { ...reaction, active: false });
    await provider.react(accessOf(stub), { ...reaction, active: false });

    expect(stub.messages.get('C1')?.[0]?.reactions).toEqual([]);
  });

  it('marks a conversation as read and links to a message', async () => {
    const provider = providerFor(stub);

    await provider.markRead(accessOf(stub), target);

    expect(stub.readMarks.get('C1')).toBe(slackTs(1));
    expect(await provider.permalink(accessOf(stub), target)).toBe(
      'https://acme.slack.test/archives/C1/p1798540000000001',
    );
  });
});
