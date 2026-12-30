import { beforeEach, describe, expect, it } from 'vitest';
import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  type ChatTestEngine,
  createChatTestEngine,
  minutesBefore,
  THREAD_OWNER,
  THREAD_ROOT_TS,
  threadReply as reply,
  threadRoot as root,
  threadSteps,
  tsOf,
} from '../support/chat';

const CHANGED = { type: 'conversation.changed', conversationId: CHAT_CHANNEL_ID };
const EDITED = { editedAt: minutesBefore(1).toISOString() };

describe('chat read position of threads', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
    await engine.services.connections.update({ id: CHAT_CONNECTION_ID, showAll: true });
  });

  const { receive, edit, attention, loadThread, readUpTo } = threadSteps(() => engine);

  describe('a live reply that a loaded thread stored first', () => {
    const waiting = reply(9, 'čo ty?', { mentionsSelf: true });

    it('waits for the owner', async () => {
      await loadThread(root({ replyCount: 1 }), waiting);
      expect(await attention()).toEqual([]);

      await receive(waiting);

      expect(await attention()).toEqual([['čo ty?', true]]);
    });

    it('does not wait once the thread was read', async () => {
      await loadThread(root({ replyCount: 1 }), waiting);
      await readUpTo(waiting.ts);

      await receive(waiting, waiting);

      expect(await attention()).toEqual([]);
    });
  });

  describe('an edited reply', () => {
    const plain = reply(9, 'pozrite sa');
    const mention = { ...plain, ...EDITED, text: 'pozri sa ty', mentionsSelf: true };

    it('starts to wait when the owner is mentioned in it', async () => {
      await receive(root(), plain);
      expect(await attention()).toEqual([]);

      await edit(mention);

      expect(await attention()).toEqual([['pozri sa ty', true]]);
    });

    it('starts to wait when a loaded thread brings the edit', async () => {
      await receive(root(), plain);

      await loadThread(root({ replyCount: 1 }), mention);

      expect(await attention()).toEqual([['pozri sa ty', true]]);
      expect(engine.events.published).toContainEqual(CHANGED);
    });

    it('stops waiting when its only mention is gone', async () => {
      await receive(root(), { ...plain, mentionsSelf: true });
      expect(await attention()).toHaveLength(1);

      await edit({ ...plain, ...EDITED });

      expect(await attention()).toEqual([]);
    });

    it('keeps waiting without the mention in a thread of the owner', async () => {
      await receive(root({ authorId: THREAD_OWNER }), { ...plain, mentionsSelf: true });

      await edit({ ...plain, ...EDITED });

      expect(await attention()).toEqual([['pozrite sa', false]]);
    });

    it('does not return after reading when only its text changes', async () => {
      await receive(root(), { ...plain, mentionsSelf: true });
      await readUpTo(plain.ts);

      await edit(mention);

      expect(await attention()).toEqual([]);
    });
  });

  describe('a delayed older reply', () => {
    it('does not bring back a thread that was read here', async () => {
      await receive(root({ authorId: THREAD_OWNER }), reply(5, 'novšia'));
      await readUpTo(tsOf(minutesBefore(5)));

      await receive(reply(6, 'oneskorená', { mentionsSelf: true }));

      expect(await attention()).toEqual([]);
    });

    it('does not bring back a thread that was read elsewhere', async () => {
      const newer = reply(5, 'novšia');
      await loadThread(root({ replyCount: 1, threadReadTs: newer.ts }), newer);

      await receive(reply(6, 'oneskorená', { mentionsSelf: true }));

      expect(await attention()).toEqual([]);
    });

    it('never moves the position back', async () => {
      await readUpTo(tsOf(minutesBefore(5)));
      await readUpTo(tsOf(minutesBefore(20)));

      expect(await engine.repositories.threadReads.find(CHAT_CHANNEL_ID, THREAD_ROOT_TS)).toBe(
        tsOf(minutesBefore(5)),
      );
    });
  });

  it('forgets every waiting reply of a long thread at once', async () => {
    const replies = Array.from({ length: 620 }, (_, index) =>
      reply(40 - index * 0.05, `odpoveď ${String(index)}`),
    );
    await receive(root({ authorId: THREAD_OWNER }), ...replies);

    await readUpTo(replies.at(-1)?.ts ?? '');

    expect(await attention()).toEqual([]);
    expect(await engine.repositories.messages.awaitingReplies(1_000)).toEqual([]);
  });

  it('tells the client about a waiting reply that a loaded thread no longer has', async () => {
    const waiting = reply(9, 'čo ty?', { mentionsSelf: true });
    await receive(root(), waiting);
    engine.events.clear();

    await loadThread(root());

    expect(await attention()).toEqual([]);
    expect(engine.events.published).toEqual([CHANGED]);
  });

  it('prunes positions together with the messages', async () => {
    await readUpTo(tsOf(minutesBefore(5)));
    engine.clock.advance(31 * 24 * 60 * 60_000);

    await engine.sync.pruneExpired();

    expect(await engine.repositories.threadReads.find(CHAT_CHANNEL_ID, THREAD_ROOT_TS)).toBeNull();
  });

  describe('replies that came while Relay was closed', () => {
    const readTs = tsOf(minutesBefore(45));

    beforeEach(() => {
      engine.clock.advance(20 * 60_000);
    });

    it('wait when Slack says that they are unread', async () => {
      engine.events.clear();

      await loadThread(
        root({ replyCount: 2, threadReadTs: tsOf(minutesBefore(-3)) }),
        reply(-3, 'prečítaná', { mentionsSelf: true }),
        reply(-4, 'neprečítaná', { mentionsSelf: true }),
      );

      expect(await attention()).toEqual([['neprečítaná', true]]);
      expect(engine.events.published).toContainEqual(CHANGED);
    });

    it('do not wait when Slack does not know the position', async () => {
      await loadThread(root({ replyCount: 1 }), reply(-4, 'zmienka', { mentionsSelf: true }));

      expect(await attention()).toEqual([]);
    });

    it('do not wait when they do not concern the owner or are answered', async () => {
      await loadThread(root({ replyCount: 1, threadReadTs: readTs }), reply(-4, 'medzi nami'));
      expect(await attention()).toEqual([]);

      await loadThread(
        root({ replyCount: 3, threadReadTs: readTs }),
        reply(-4, 'medzi nami'),
        reply(-5, 'čo ty?', { mentionsSelf: true }),
        reply(-6, 'súhlasím', { authorId: THREAD_OWNER }),
      );

      expect(await attention()).toEqual([]);
    });

    it('do not flood the list with what is older than the tracking', async () => {
      await loadThread(
        root({ replyCount: 2, threadReadTs: readTs }),
        reply(40, 'stará zmienka', { mentionsSelf: true }),
        reply(39, 'stará odpoveď', { threadIsOwn: true }),
      );

      expect(await attention()).toEqual([]);
    });
  });
});
