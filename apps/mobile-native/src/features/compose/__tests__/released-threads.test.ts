import { MessageIdSchema } from '@relay/shared';
import {
  basisOf,
  newEntry,
  storedEntry,
  sampleDraft,
  threadIdOf,
} from '../../../../test/support/journal-entries';
import { resetComposerSessions, useComposerSessions } from '../composer-sessions';
import { mailOfEntry } from '../journal-mail';
import type { DraftEdit } from '../journaled-send';
import { ReleasedThreads } from '../released-threads';

const GONE = MessageIdSchema.parse('msg_gone');
const KEPT = MessageIdSchema.parse('msg_kept');
const NEWER = MessageIdSchema.parse('msg_newer');
const THREAD = threadIdOf('deleted');

const replyTo = (messageId: string) =>
  sampleDraft({ inReplyToThreadId: THREAD, inReplyToMessageId: MessageIdSchema.parse(messageId) });

const editOf = (messageId: string): DraftEdit => ({
  draft: replyTo(messageId),
  recipientText: '',
  subject: 'Ponuka',
});

const reopenedReply = (messageId: string) =>
  mailOfEntry(
    storedEntry('send-1', {
      ...newEntry('send-1'),
      draft: replyTo(messageId),
      thread: { threadId: THREAD, origin: 'mail' },
    }),
  );

const openReopened = (messageId: string): string =>
  useComposerSessions.getState().reopen(reopenedReply(messageId), {
    notice: null,
    journalId: 'send-1',
    basis: basisOf(['pending']),
    warn: false,
  });

const composerOf = (id: string) => useComposerSessions.getState().sessions[id];

describe('ReleasedThreads', () => {
  afterEach(() => {
    resetComposerSessions();
  });

  it('drops the replied thread from a composer that was open during the deletion', () => {
    const releases = new ReleasedThreads();
    const id = openReopened(GONE);

    releases.record({ threadId: THREAD, survivors: null }, new Set([GONE]));

    expect(composerOf(id)?.thread).toBeNull();
    expect(composerOf(id)?.session.content).toMatchObject({
      inReplyToThreadId: null,
      inReplyToMessageId: null,
    });
    expect(composerOf(id)?.session.initial.content.inReplyToThreadId).toBeNull();
  });

  it('keeps releasing a gone thread from edits and reopened mails read before the deletion', () => {
    const releases = new ReleasedThreads();

    releases.record({ threadId: THREAD, survivors: null }, new Set([GONE]));

    expect(releases.edit(editOf(GONE)).draft).toMatchObject({
      inReplyToThreadId: null,
      inReplyToMessageId: null,
    });
    const mail = releases.mail(reopenedReply(GONE));
    expect(mail.thread).toBeNull();
    expect(mail.session.content.inReplyToThreadId).toBeNull();
  });

  it('drops only the deleted message when the thread survives in another folder', () => {
    const releases = new ReleasedThreads();
    const id = openReopened(GONE);

    releases.record({ threadId: THREAD, survivors: new Set([KEPT]) }, new Set([GONE, KEPT]));

    expect(composerOf(id)?.session.content).toMatchObject({
      inReplyToThreadId: THREAD,
      inReplyToMessageId: null,
    });
    expect(composerOf(id)?.thread).toMatchObject({ threadId: THREAD });
    expect(releases.edit(editOf(GONE)).draft.inReplyToMessageId).toBeNull();
    expect(releases.edit(editOf(KEPT)).draft.inReplyToMessageId).toBe(KEPT);
  });

  it('keeps a reply to a message that reached the surviving thread later', () => {
    const releases = new ReleasedThreads();
    const id = openReopened(NEWER);

    releases.record({ threadId: THREAD, survivors: new Set([KEPT]) }, new Set([GONE, KEPT]));

    expect(releases.edit(editOf(NEWER)).draft.inReplyToMessageId).toBe(NEWER);
    expect(composerOf(id)?.session.content.inReplyToMessageId).toBe(NEWER);
    expect(releases.mail(reopenedReply(NEWER)).session.content.inReplyToMessageId).toBe(NEWER);
  });

  it('releases a queued edit of an open composer when the thread was not read before', () => {
    const releases = new ReleasedThreads();
    const id = openReopened(GONE);

    releases.record({ threadId: THREAD, survivors: new Set([KEPT]) }, null);

    expect(composerOf(id)?.session.content.inReplyToMessageId).toBeNull();
    expect(releases.edit(editOf(GONE)).draft).toMatchObject({
      inReplyToThreadId: THREAD,
      inReplyToMessageId: null,
    });
    expect(releases.edit(editOf(KEPT)).draft.inReplyToMessageId).toBe(KEPT);
    expect(releases.edit(editOf(NEWER)).draft.inReplyToMessageId).toBe(NEWER);
  });

  it('leaves composers on other threads alone', () => {
    const releases = new ReleasedThreads();
    const id = openReopened(GONE);
    const before = composerOf(id);

    releases.record({ threadId: threadIdOf('other'), survivors: null }, null);

    expect(composerOf(id)).toBe(before);
  });
});
