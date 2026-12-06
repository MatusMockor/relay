import { type ComposeRecipients, hasRecipient, invalidEntry } from './recipients';

export const messageProblem = ({
  recipients,
  subject,
}: {
  readonly recipients: ComposeRecipients;
  readonly subject: string;
}): string | null => {
  const invalid = invalidEntry(recipients);
  if (invalid !== undefined) {
    return `Oprav neplatnú adresu ${invalid.address.email}`;
  }
  if (!hasRecipient(recipients)) {
    return 'Doplň, komu správu posielaš';
  }
  if (subject.trim() === '') {
    return 'Doplň predmet správy';
  }
  return null;
};
