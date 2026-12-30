import { bestMatches } from './best-matches';
import type { Command } from './command';

export interface CommandGroup {
  readonly title: string;
  readonly commands: readonly Command[];
}

export const SOURCES_TITLE = 'Zdroje';
export const COMMANDS_TITLE = 'Akcie';

const IDLE_COMMANDS = 20;
const TYPED_SOURCES = 8;
const TYPED_COMMANDS = 6;

const isSource = ({ group }: Command): boolean => group === 'sources';

const filled = (groups: readonly CommandGroup[]): readonly CommandGroup[] =>
  groups.filter(({ commands }) => commands.length > 0);

const idleGroups = (commands: readonly Command[]): readonly CommandGroup[] => {
  const shown = commands.filter(({ typedOnly }) => typedOnly !== true);
  return filled([
    { title: SOURCES_TITLE, commands: shown.filter(isSource) },
    {
      title: COMMANDS_TITLE,
      commands: shown.filter((command) => !isSource(command)).slice(0, IDLE_COMMANDS),
    },
  ]);
};

const searchedText = ({ label, alias }: Command): string => `${label} ${alias}`;

export const commandGroups = (
  commands: readonly Command[],
  query: string,
): readonly CommandGroup[] => {
  if (query.trim() === '') {
    return idleGroups(commands);
  }
  const ranked = bestMatches(commands, searchedText, query);
  const sources = ranked.filter(({ item }) => isSource(item));
  const actions = ranked.filter(({ item }) => !isSource(item));
  const groups = [
    { title: SOURCES_TITLE, ranked: sources.slice(0, TYPED_SOURCES) },
    { title: COMMANDS_TITLE, ranked: actions.slice(0, TYPED_COMMANDS) },
  ].sort((left, right) => (right.ranked[0]?.score ?? 0) - (left.ranked[0]?.score ?? 0));
  return filled(
    groups.map((group) => ({
      title: group.title,
      commands: group.ranked.map(({ item }) => item),
    })),
  );
};
