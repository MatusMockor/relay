import {
  type Address,
  AddressSchema,
  type DraftContent,
  DraftContentSchema,
  type RecoveryContent,
} from '@relay/shared';

type Unfinished = RecoveryContent['to'][number];

const MAX_SUBJECT = DraftContentSchema.shape.subject.maxLength ?? 0;

const namedOrPlain = ({ name, email }: Unfinished): Address | null =>
  [
    { name, email },
    { name: null, email },
  ].find((address) => AddressSchema.safeParse(address).success) ?? null;

const usable = (addresses: readonly Unfinished[]): Address[] =>
  addresses.flatMap((address) => namedOrPlain(address) ?? []);

const unusable = (addresses: readonly Unfinished[]): string[] =>
  addresses.filter((address) => namedOrPlain(address) === null).map(({ email }) => email);

export const isSubjectTooLong = ({ subject }: RecoveryContent): boolean =>
  subject.length > MAX_SUBJECT;

export const draftOfCopy = (content: RecoveryContent): DraftContent => {
  const { to, cc, bcc, subject, body } = content;
  const displaced = [
    ...(isSubjectTooLong(content) ? [subject] : []),
    ...unusable([...to, ...cc, ...bcc]),
  ];
  return {
    ...content,
    to: usable(to),
    cc: usable(cc),
    bcc: usable(bcc),
    subject: subject.slice(0, MAX_SUBJECT),
    body: displaced.length === 0 ? body : `${displaced.join('\n')}\n\n${body}`,
    attachments: [],
  };
};
