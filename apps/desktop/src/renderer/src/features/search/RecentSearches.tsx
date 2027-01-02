import { Icon } from '@relay/ui';
import type { SearchPlace } from './chat/search-place';
import { PaletteOption } from './PaletteOption';
import type { PaletteEntry } from './palette-entries';

export interface RecentSearchesProps {
  readonly entries: readonly PaletteEntry[];
  readonly active: PaletteEntry | undefined;
  readonly place: SearchPlace;
  readonly optionId: (entry: PaletteEntry) => string;
  readonly onHover: (entry: PaletteEntry) => void;
  readonly onPick: (entry: PaletteEntry) => void;
}

const CHAT_HINT = 'Hľadaj podľa autora alebo textu správy. Staršie správy nájdem priamo v Slacku.';

const HINTS: Readonly<Record<SearchPlace['kind'], string>> = {
  everything: 'Hľadaj podľa mena, názvu alebo textu. Prehľadám všetky pripojené zdroje naraz.',
  agents: 'Hľadaj podľa názvu, kódu, projektu, agenta alebo názvu otvoreného dokumentu či súboru.',
  mail: 'Hľadaj podľa odosielateľa, predmetu alebo textu. Staršiu poštu prehľadám aj na serveri.',
  workspace: CHAT_HINT,
  conversation: CHAT_HINT,
};

export function RecentSearches({
  entries,
  active,
  place,
  optionId,
  onHover,
  onPick,
}: RecentSearchesProps) {
  if (entries.length === 0) {
    return <div className="pal-empty">{HINTS[place.kind]}</div>;
  }
  return (
    <div role="group" aria-label="Nedávne hľadania">
      <div className="spal-sec">Nedávne hľadania</div>
      {entries.map((entry) =>
        entry.kind === 'recent' ? (
          <PaletteOption
            key={entry.key}
            id={optionId(entry)}
            active={entry === active}
            className="spal-cmd"
            onHover={() => {
              onHover(entry);
            }}
            onPick={() => {
              onPick(entry);
            }}
          >
            <Icon name="search" size={14} />
            {entry.query}
          </PaletteOption>
        ) : null,
      )}
    </div>
  );
}
