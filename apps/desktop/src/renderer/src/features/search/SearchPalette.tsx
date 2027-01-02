import { Icon, Sheet } from '@relay/ui';
import { useRef } from 'react';
import { placeLabel, type SearchPlace } from './chat/search-place';
import { SearchPlaces } from './chat/SearchPlaces';
import type { SearchPlaceModel } from './chat/use-search-place';
import { paletteKeyHandler } from './palette-keys';
import { RecentSearches } from './RecentSearches';
import { closeSearchPalette } from './search-actions';
import { SearchChips } from './SearchChips';
import { SearchFound } from './SearchFound';
import { SearchKeys } from './SearchKeys';
import { useActiveOptionScroll } from './use-active-option-scroll';
import { useSearchPalette } from './use-search-palette';

const LABELS: Readonly<Record<SearchPlace['kind'], (name: string) => string>> = {
  mail: () => 'Hľadať v pošte',
  everything: () => 'Hľadať všade',
  agents: () => 'Hľadať v práci agentov',
  workspace: (name) => `Hľadať vo workspace ${name}`,
  conversation: (name) => `Hľadať v konverzácii ${name}`,
};

const labelOf = ({ place, names }: SearchPlaceModel): string =>
  LABELS[place.kind](placeLabel(place, names));

export function SearchPalette() {
  const model = useSearchPalette();
  const input = useRef<HTMLInputElement>(null);
  const searching = model.query.trim() !== '';
  const activeId = model.active === undefined ? undefined : model.optionId(model.active);
  useActiveOptionScroll(model.followActive ? activeId : undefined);
  const label = labelOf(model.places);
  const { inMail } = model;
  return (
    <Sheet
      placement="top"
      label={label}
      className="pal spal"
      onClose={closeSearchPalette}
      onKey={paletteKeyHandler(model, () => input.current)}
    >
      <div className="pal-in">
        <Icon name="search" />
        <input
          ref={input}
          autoFocus
          role="combobox"
          aria-expanded={model.entries.length > 0}
          aria-controls={model.listId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          placeholder={`${label}…`}
          autoComplete="off"
          spellCheck={false}
          aria-label={label}
          value={model.query}
          onChange={(event) => {
            model.setQuery(event.target.value);
          }}
        />
        <span className="spal-esc" aria-hidden="true">
          Esc
        </span>
      </div>
      <SearchPlaces model={model.places} onChoose={model.choosePlace} />
      {inMail ? <SearchChips filters={model.filters} onToggle={model.toggle} /> : null}
      <div className="pal-body" id={model.listId} role="listbox" aria-label="Výsledky hľadania">
        {searching ? (
          <SearchFound model={model} />
        ) : (
          <RecentSearches
            entries={model.entries}
            active={model.active}
            place={model.places.place}
            optionId={model.optionId}
            onHover={model.hover}
            onPick={model.pick}
          />
        )}
      </div>
      <SearchKeys inMail={inMail} />
    </Sheet>
  );
}
