import { type ComposeRecipients, messageProblem } from '@relay/client';
import type { ComposeAttachment } from './attachments/compose-attachment';

export interface ComposeCheck {
  readonly recipients: ComposeRecipients;
  readonly body: string;
  readonly attachments: readonly ComposeAttachment[];
  readonly removing: boolean;
}

export const composeProblem = ({
  recipients,
  body,
  attachments,
  removing,
}: ComposeCheck): string | null => {
  const problem = messageProblem({ recipients, body });
  if (problem !== null) {
    return problem;
  }
  if (removing || attachments.some((item) => item.kind === 'uploading')) {
    return 'Počkaj, kým sa dokončia zmeny príloh';
  }
  if (attachments.some((item) => item.kind === 'failed')) {
    return 'Odstráň prílohy, ktoré sa nepodarilo nahrať';
  }
  return null;
};
