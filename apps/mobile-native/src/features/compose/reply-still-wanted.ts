import type { ArchiveGuard } from '@relay/client/react';
import type { SendJournal } from './send-journal';

export const replyStillWanted =
  (journal: SendJournal, id: string): ArchiveGuard =>
  async () => {
    const entry = await journal.read(id).catch(() => null);
    return entry?.replied !== null;
  };
