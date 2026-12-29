import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  accessOf,
  channel,
  directMessage,
  providerFor,
  slackMessage,
  slackTs,
  slackUser,
} from './support/slack';

describe('SlackChatProvider directory', () => {
  let stub: SlackStub;

  beforeEach(async () => {
    stub = await startSlackStub();
    stub.users.push(slackUser('U1ALICE', 'Alica'), slackUser('U2BOB', 'Bob'));
    stub.conversations.push(channel('C1', 'general'));
  });

  afterEach(async () => {
    await stub.close();
  });

  it('lists every kind of conversation across pages with muted ones marked', async () => {
    stub.pageSize = 2;
    stub.conversations.push(
      channel('C2', 'tajny', { is_private: true, topic: { value: 'A &amp; B' }, muted: true }),
      directMessage('D1', 'U1ALICE', { last_read: slackTs(3) }),
      { id: 'G1', name: 'mpdm-owner--alica--bob-1', is_mpim: true, is_private: true },
      channel('C3', 'stary', { is_archived: true }),
      directMessage('D9', 'U9GONE'),
    );

    const provider = providerFor(stub);
    await provider.members(accessOf(stub));
    const conversations = await provider.conversations(accessOf(stub));

    const base = { topic: null, memberId: null, muted: false, archived: false, lastReadTs: null };
    expect(conversations).toEqual([
      { ...base, externalId: 'C1', kind: 'channel', name: 'general' },
      {
        ...base,
        externalId: 'C2',
        kind: 'privateChannel',
        name: 'tajny',
        topic: 'A & B',
        muted: true,
      },
      {
        ...base,
        externalId: 'D1',
        kind: 'direct',
        name: 'Alica',
        memberId: 'U1ALICE',
        lastReadTs: slackTs(3),
      },
      { ...base, externalId: 'G1', kind: 'group', name: 'Alica, Bob' },
      { ...base, externalId: 'C3', kind: 'channel', name: 'stary', archived: true },
      { ...base, externalId: 'D9', kind: 'direct', name: 'U9GONE', memberId: 'U9GONE' },
    ]);
  });

  it('names many direct messages from the member list instead of one by one', async () => {
    stub.pageSize = 20;
    for (let index = 100; index < 160; index += 1) {
      stub.users.push(slackUser(`U${index}`, `Človek ${index}`));
      stub.conversations.push(directMessage(`D${index}`, `U${index}`));
    }

    const conversations = await providerFor(stub).conversations(accessOf(stub));

    expect(conversations.at(-1)?.name).toBe('Človek 159');
    expect(stub.requestsTo('users.info')).toEqual([]);
  });

  it('reads one conversation with its read mark and keeps the known mute', async () => {
    stub.conversations.push(
      channel('C2', 'tichy', { muted: true, last_read: slackTs(7) }),
      channel('C3', 'cudzi', { is_member: false }),
    );
    const provider = providerFor(stub);
    await provider.conversations(accessOf(stub));

    expect(await provider.conversation(accessOf(stub), 'C2')).toMatchObject({
      muted: true,
      lastReadTs: slackTs(7),
    });
    expect(await provider.conversation(accessOf(stub), 'C3')).toBeNull();
    expect(await provider.conversation(accessOf(stub), 'C404')).toBeNull();
  });

  it('forgets the people of a removed connection, late answers included', async () => {
    const provider = providerFor(stub);
    const access = accessOf(stub);
    const newest = { externalId: 'C1', oldest: null, latest: null, cursor: null, limit: 10 };
    stub.messages.set('C1', [slackMessage(1)]);
    const lookups = () => stub.requestsTo('users.info').length;
    await provider.history(access, newest);
    await provider.history(access, newest);
    expect(lookups()).toBe(1);

    const late = provider.history(access, newest);
    provider.release(access);
    expect((await late).messages[0]?.authorName).toBe('Alica');
    expect(lookups()).toBe(2);
    await provider.history(access, newest);
    expect(lookups()).toBe(3);

    const again = { ...access, connectedAt: '2026-12-29T09:00:00.000Z' };
    await provider.history(again, newest);
    await provider.history(again, newest);
    expect(lookups()).toBe(4);
  });

  it('lists members and custom emoji with aliases unchanged', async () => {
    stub.pageSize = 2;
    stub.users.push(slackUser('U3', '', { is_bot: true, name: 'robot', real_name: null }));
    Object.assign(stub.emoji, {
      parrot: 'https://emoji.test/parrot.gif',
      papagaj: 'alias:parrot',
      palec: 'alias:thumbsup',
      zly: 'javascript:alert(1)',
    });
    const provider = providerFor(stub);

    const members = await provider.members(accessOf(stub));

    expect(members.map(({ displayName, isBot }) => [displayName, isBot])).toEqual([
      ['Olívia', false],
      ['Alica', false],
      ['Bob', false],
      ['robot', true],
    ]);
    expect(await provider.member(accessOf(stub), 'U2BOB')).toMatchObject({ displayName: 'Bob' });
    expect(await provider.member(accessOf(stub), 'U404')).toBeNull();
    expect(await provider.customEmoji(accessOf(stub))).toEqual([
      { name: 'parrot', url: 'https://emoji.test/parrot.gif' },
      { name: 'papagaj', url: 'alias:parrot' },
      { name: 'palec', url: 'alias:thumbsup' },
    ]);
  });
});
