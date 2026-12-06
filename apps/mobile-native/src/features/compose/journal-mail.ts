import { type ComposerSession, mailSubjectOf, type OutgoingMail } from '@relay/client/mobile';
import { type DraftEdit, type JournaledSend, mayHaveLeft } from './journaled-send';

const ID_BYTES = 16;

export const randomHexId = (random: (bytes: Uint8Array) => void): string => {
  const bytes = new Uint8Array(ID_BYTES);
  random(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

export const sessionOfEntry = ({ draft, recipientText }: JournaledSend): ComposerSession => ({
  content: draft,
  recipientText,
  initial: { content: draft, recipientText },
});

export const mailOfEntry = (entry: JournaledSend): OutgoingMail => ({
  session: sessionOfEntry(entry),
  thread: entry.thread,
});

export const warnsOf = ({ state, uncertainSeen }: JournaledSend): boolean =>
  uncertainSeen || mayHaveLeft(state);

export const draftEditOf = (session: ComposerSession): DraftEdit => ({
  draft: session.content,
  recipientText: session.recipientText,
  subject: mailSubjectOf({ session, thread: null }),
});
