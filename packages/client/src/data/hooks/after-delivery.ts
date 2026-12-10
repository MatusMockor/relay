import type { QueryClient } from '@tanstack/react-query';
import type { MailClient } from '../MailClient';
import {
  alwaysWanted,
  type ArchiveGuard,
  archiveReplied,
  type RepliedThread,
} from './archive-replied';
import type { DeliveryOutcome } from './deliver-mail';
import { refreshMail } from './refresh-mail';

export type AfterDeliveryResult = 'done' | 'failed';

export const afterDelivery = async (
  client: MailClient,
  queryClient: QueryClient,
  outcome: DeliveryOutcome,
  replied: RepliedThread | null,
  stillWanted: ArchiveGuard = alwaysWanted,
): Promise<AfterDeliveryResult> => {
  if (outcome.kind !== 'sent') {
    return 'done';
  }
  const archived = replied === null ? 'kept' : await archiveReplied(client, replied, stillWanted);
  refreshMail(queryClient, replied?.id ?? outcome.threadId);
  return archived === 'failed' ? 'failed' : 'done';
};
