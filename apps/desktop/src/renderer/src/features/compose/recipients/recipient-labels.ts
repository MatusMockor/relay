import type { RecipientKind } from '@relay/client';

export const RECIPIENT_LABELS: Readonly<Record<RecipientKind, string>> = {
  to: 'Komu',
  cc: 'Kópia',
  bcc: 'Skrytá kópia',
};
