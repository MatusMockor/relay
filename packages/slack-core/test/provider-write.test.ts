import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import {
  DeliveryUncertainError,
  ForbiddenError,
  NotFoundError,
  ProviderError,
} from '@relay/engine';
import { chatLiteralText, deliveredChatText } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { accessOf, channel, providerFor, slackMessage, slackTs, slackUser } from './support/slack';

const REFERENCES = '<@U1ALICE> <#C1GENERAL> <!here> <!channel> <!everyone>';
const SPACE = { type: 'text', text: ' ' };
const REFERENCE_INLINES = [
  { type: 'member', memberId: 'U1ALICE' },
  SPACE,
  { type: 'conversation', externalId: 'C1GENERAL' },
  SPACE,
  { type: 'broadcast', range: 'here' },
  SPACE,
  { type: 'broadcast', range: 'channel' },
  SPACE,
  { type: 'broadcast', range: 'everyone' },
];

describe('SlackChatProvider writing', () => {
  let stub: SlackStub;
  const target = { externalId: 'C1', ts: slackTs(1), threadTs: null };
  const draft = { externalId: 'C1', threadTs: null, text: 'Ahoj', alsoInChannel: false };

  beforeEach(async () => {
    stub = await startSlackStub();
    stub.users.push(slackUser('U1ALICE', 'Alica'));
    stub.conversations.push(channel('C1', 'general'), channel('C1GENERAL', 'general'));
    stub.messages.set('C1', [slackMessage(1, { user: 'U0OWNER' }), slackMessage(2)]);
  });

  afterEach(async () => {
    await stub.close();
  });

  it('sends typed text without mentioning anybody', async () => {
    const typed = '<!channel> <!here> <!subteam^S1> <@U1ALICE> <#C1GENERAL> @channel a < b & c';

    const message = await providerFor(stub).send(accessOf(stub), {
      ...draft,
      text: chatLiteralText(typed),
    });

    expect(stub.notifiedTexts).toEqual([]);
    expect(message).toMatchObject({
      externalId: 'C1',
      threadTs: null,
      authorId: 'U0OWNER',
      authorName: 'Olívia',
      text: typed,
      mentionsSelf: false,
    });
    expect(message.blocks).toEqual([
      { type: 'paragraph', content: [expect.objectContaining({ type: 'text', text: typed })] },
    ]);
    expect(Object.keys(stub.requestsTo('chat.postMessage')[0]?.params ?? {}).sort()).toEqual([
      'channel',
      'text',
    ]);
  });

  it('sends chosen people, channels and broadcasts as Slack references', async () => {
    const message = await providerFor(stub).send(accessOf(stub), { ...draft, text: REFERENCES });

    expect(stub.requestsTo('chat.postMessage')[0]?.params.text).toBe(REFERENCES);
    expect(stub.notifiedTexts).toEqual([REFERENCES]);
    expect(message.text).toBe('@Alica #general @here @channel @everyone');
    expect(message.blocks).toMatchObject([{ type: 'paragraph', content: REFERENCE_INLINES }]);
  });

  it.each([REFERENCES, chatLiteralText(REFERENCES), `*${REFERENCES}* a < b & c <@nikto>`])(
    'recognises %s in the history when the reply was lost',
    async (text) => {
      const provider = providerFor(stub);
      stub.failNext('chat.postMessage', 'lostReply');

      await expect(provider.send(accessOf(stub), { ...draft, text })).rejects.toThrow(
        DeliveryUncertainError,
      );

      const range = { externalId: 'C1', cursor: null, limit: 50, oldest: null, latest: null };
      const { messages } = await provider.history(accessOf(stub), range);
      expect(messages.map(deliveredChatText(text))).toEqual([false, false, true]);
    },
  );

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

  it('edits a message to hold Slack references', async () => {
    const edited = await providerFor(stub).edit(accessOf(stub), { ...target, text: REFERENCES });

    expect(stub.requestsTo('chat.update')[0]?.params.text).toBe(REFERENCES);
    expect(stub.notifiedTexts).toEqual([REFERENCES]);
    expect(edited.blocks).toMatchObject([{ type: 'paragraph', content: REFERENCE_INLINES }]);
  });

  it('edits only the own message and keeps typed text escaped', async () => {
    const provider = providerFor(stub);

    const edited = await provider.edit(accessOf(stub), {
      ...target,
      text: chatLiteralText('<!channel>'),
    });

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
