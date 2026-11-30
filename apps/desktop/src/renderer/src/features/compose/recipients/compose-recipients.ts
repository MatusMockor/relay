import type { RecipientKind } from '@relay/client';

export const RECIPIENT_INPUT_IDS: Readonly<Record<RecipientKind, string>> = {
  to: 'nm-to',
  cc: 'nm-cc',
  bcc: 'nm-bcc',
};
