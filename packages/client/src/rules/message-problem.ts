import { type ComposeRecipients, hasRecipient, invalidEntry } from './recipients';

export const messageProblem = ({
  recipients,
  body,
}: {
  readonly recipients: ComposeRecipients;
  readonly body: string;
}): string | null => {
  const invalid = invalidEntry(recipients);
  if (invalid !== undefined) {
    return `Oprav neplatnú adresu ${invalid.address.email}`;
  }
  if (!hasRecipient(recipients)) {
    return 'Doplň, komu správu posielaš';
  }
  if (body.trim() === '') {
    return 'Správa je prázdna';
  }
  return null;
};
