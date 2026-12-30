import { useDiscordShortcuts } from '../../../data/hooks/use-discord-shortcuts';
import { useDiscordChecks } from '../../discord-checks/use-discord-checks';
import { NO_MATCHES, type ShownMatches, shownMatches } from '../shown-matches';
import { type DiscordHit, matchingDiscord } from './discord-matches';

export const useDiscordResults = (query: string, searched: boolean): ShownMatches<DiscordHit> => {
  const shortcuts = useDiscordShortcuts();
  const checks = useDiscordChecks();
  return searched && query.trim() !== ''
    ? shownMatches(matchingDiscord(shortcuts, checks, query))
    : NO_MATCHES;
};
