import { useDiscordShortcuts } from '../../../data/hooks/use-discord-shortcuts';
import { useDiscordCheckList } from '../../discord-checks/use-discord-checks';
import { NO_MATCHES, type ShownMatches, shownMatches } from '../shown-matches';
import { type DiscordHit, matchingDiscord } from './discord-matches';

export interface DiscordResults extends ShownMatches<DiscordHit> {
  readonly checksFailed: boolean;
}

const IDLE: DiscordResults = { ...NO_MATCHES, checksFailed: false };

export const useDiscordResults = (query: string, searched: boolean): DiscordResults => {
  const shortcuts = useDiscordShortcuts();
  const { checks, error } = useDiscordCheckList();
  return searched && query.trim() !== ''
    ? { ...shownMatches(matchingDiscord(shortcuts, checks, query)), checksFailed: error !== null }
    : IDLE;
};
