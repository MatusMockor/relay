import { useOpenRun } from '../agents/use-open-run';
import { useOpenT3Thread } from '../agents/use-open-t3-thread';
import { openChatHit } from './chat/open-chat-hit';
import { openDiscordHit, openWorkMatch } from './open-elsewhere';
import type { FoundEntry } from './palette-entries';
import { openSearchResult } from './search-actions';

export const useOpenEntry = (): ((entry: FoundEntry, query: string) => void) => {
  const openers = { openRun: useOpenRun(), openThread: useOpenT3Thread() };
  return (entry, query) => {
    if (entry.kind === 'message') {
      openChatHit(entry.hit, query);
      return;
    }
    if (entry.kind === 'work') {
      openWorkMatch(entry.match, query, openers);
      return;
    }
    if (entry.kind === 'discord') {
      openDiscordHit(entry.hit, query, openers);
      return;
    }
    openSearchResult(entry.result.thread.id, query);
  };
};
