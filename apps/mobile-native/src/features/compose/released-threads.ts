import type { ComposerSession, OutgoingMail } from '@relay/client/mobile';
import type { DraftContent } from '@relay/shared';
import { type OpenComposer, useComposerSessions } from './composer-sessions';
import type { DraftEdit } from './journaled-send';
import { releasedDraft, releasedThread, type ThreadRelease } from './journal-thread-release';
import {
  lastingDraft,
  lastingRelease,
  type LastingRelease,
  lastingThread,
  parentsIn,
} from './lasting-release';

type Release<T> = (value: T) => T;

export type QueuedDrafts = () => readonly DraftContent[];

const releasedSession = (
  session: ComposerSession,
  draft: Release<DraftContent>,
): ComposerSession => ({
  ...session,
  content: draft(session.content),
  initial: { ...session.initial, content: draft(session.initial.content) },
});

const releasedMail = (
  mail: OutgoingMail,
  draft: Release<DraftContent>,
  thread: Release<OutgoingMail['thread']>,
): OutgoingMail => ({ session: releasedSession(mail.session, draft), thread: thread(mail.thread) });

export const releasedMailBy =
  (release: ThreadRelease): Release<OutgoingMail> =>
  (mail) =>
    releasedMail(
      mail,
      (content) => releasedDraft(content, release),
      (thread) => releasedThread(thread, release),
    );

const fromLasting =
  (lasting: LastingRelease): Release<OutgoingMail> =>
  (mail) =>
    releasedMail(
      mail,
      (content) => lastingDraft(content, lasting),
      (thread) => lastingThread(thread, lasting),
    );

const refersTo = ({ session, thread }: OpenComposer, { threadId }: ThreadRelease): boolean =>
  session.content.inReplyToThreadId === threadId ||
  session.initial.content.inReplyToThreadId === threadId ||
  thread?.threadId === threadId;

const composerDrafts = (): readonly DraftContent[] =>
  Object.values(useComposerSessions.getState().sessions).flatMap(({ session }) => [
    session.content,
    session.initial.content,
  ]);

export class ReleasedThreads {
  private readonly lasting: LastingRelease[] = [];

  constructor(private readonly queued: QueuedDrafts = () => []) {}

  record(release: ThreadRelease, before: ReadonlySet<string> | null): void {
    const lasting = lastingRelease(release, before ?? this.referencedIn(release));
    const now = fromLasting(lasting);
    this.lasting.push(lasting);
    useComposerSessions.setState(({ sessions }) => ({
      sessions: Object.fromEntries(
        Object.entries(sessions).map(([id, composer]) => [
          id,
          refersTo(composer, release) ? { ...composer, ...now(composer) } : composer,
        ]),
      ),
    }));
  }

  private referencedIn({ threadId }: ThreadRelease): ReadonlySet<string> {
    return parentsIn([...composerDrafts(), ...this.queued()], threadId);
  }

  draft<T extends DraftContent>(draft: T): T {
    return this.lasting.reduce((current, lasting) => lastingDraft(current, lasting), draft);
  }

  edit(edit: DraftEdit): DraftEdit {
    return { ...edit, draft: this.draft(edit.draft) };
  }

  mail(mail: OutgoingMail): OutgoingMail {
    return this.lasting.reduce((current, lasting) => fromLasting(lasting)(current), mail);
  }
}
