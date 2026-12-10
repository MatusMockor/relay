import type { ArchiveGuard } from '@relay/client/react';
import type { SendJournal } from './send-journal';

export const replyStillWanted =
  (journal: SendJournal, id: string): ArchiveGuard =>
  () =>
    journal.read(id).then(
      (entry) => entry !== null && entry.replied !== null,
      () => false,
    );
