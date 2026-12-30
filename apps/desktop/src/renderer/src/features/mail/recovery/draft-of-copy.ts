import type { RecipientKind } from '@relay/client';
import {
  type Address,
  AddressSchema,
  type DraftContent,
  DraftContentSchema,
  type RecoveryContent,
} from '@relay/shared';
import { RECIPIENT_LABELS } from '../../compose/recipients/recipient-labels';

type Unfinished = RecoveryContent['to'][number];

const MAX_SUBJECT = DraftContentSchema.shape.subject.maxLength ?? 0;
const RECIPIENT_KINDS: readonly RecipientKind[] = ['to', 'cc', 'bcc'];
const MAX_SHOWN = 80;

const namedOrPlain = ({ name, email }: Unfinished): Address | null =>
  [
    { name, email },
    { name: null, email },
  ].find((address) => AddressSchema.safeParse(address).success) ?? null;

const usable = (addresses: readonly Unfinished[]): Address[] =>
  addresses.flatMap((address) => namedOrPlain(address) ?? []);

const shortened = (email: string): string =>
  email.length > MAX_SHOWN ? `${email.slice(0, MAX_SHOWN)}…` : email;

export const droppedRecipients = (content: RecoveryContent): readonly string[] =>
  RECIPIENT_KINDS.flatMap((kind) => {
    const dropped = content[kind].filter((address) => namedOrPlain(address) === null);
    return dropped.length === 0
      ? []
      : [`${RECIPIENT_LABELS[kind]}: ${dropped.map(({ email }) => shortened(email)).join(', ')}.`];
  });

export const isSubjectTooLong = ({ subject }: RecoveryContent): boolean =>
  subject.length > MAX_SUBJECT;

export const draftOfCopy = (content: RecoveryContent): DraftContent => {
  const { to, cc, bcc, subject, body } = content;
  return {
    ...content,
    to: usable(to),
    cc: usable(cc),
    bcc: usable(bcc),
    subject: subject.slice(0, MAX_SUBJECT),
    body: isSubjectTooLong(content) ? `${subject}\n\n${body}` : body,
    attachments: [],
  };
};
