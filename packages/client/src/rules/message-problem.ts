import { type ComposeRecipients, hasRecipient, invalidEntry } from './recipients';

export const messageProblem = (recipients: ComposeRecipients): string | null => {
  const invalid = invalidEntry(recipients);
  if (invalid !== undefined) {
    return `Oprav neplatnú adresu ${invalid.address.email}`;
  }
  if (!hasRecipient(recipients)) {
    return 'Doplň, komu správu posielaš';
  }
  return null;
};
