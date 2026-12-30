import type { Platform } from '../../platform/Platform';
import { openChatHit } from './chat/open-chat-hit';
import { openDiscordHit, openRunResult } from './open-elsewhere';
import type { FoundEntry } from './palette-entries';
import { openSearchResult } from './search-actions';

export const openEntry = (
  entry: FoundEntry,
  query: string,
  platform: Pick<Platform, 'openExternal'>,
): void => {
  if (entry.kind === 'message') {
    openChatHit(entry.hit, query);
    return;
  }
  if (entry.kind === 'run') {
    openRunResult(entry.run, query, platform);
    return;
  }
  if (entry.kind === 'discord') {
    openDiscordHit(entry.hit, query, platform);
    return;
  }
  openSearchResult(entry.result.thread.id, query);
};
