import { Icon, Kbd, Sheet } from '@relay/ui';
import { useActiveOptionScroll } from '../search/use-active-option-scroll';
import { commandPaletteKeyHandler } from './command-palette-keys';
import { itemKey } from './palette-items';
import { PaletteRow } from './PaletteRow';
import { closeCommandPalette, useCommandPalette } from './use-command-palette';

export function CommandPalette() {
  const model = useCommandPalette();
  const { active, groups, listId, optionId, query } = model;
  const activeId = active === undefined ? undefined : optionId(active);
  useActiveOptionScroll(model.followActive ? activeId : undefined);
  return (
    <Sheet
      placement="top"
      label="Príkazy"
      className="pal"
      onClose={closeCommandPalette}
      onKey={commandPaletteKeyHandler(model)}
    >
      <div className="pal-in">
        <Icon name="search" />
        <input
          autoFocus
          id="pal-q"
          role="combobox"
          aria-expanded={groups.length > 0}
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          placeholder="Prepnúť zdroj, spustiť príkaz alebo hľadať…"
          autoComplete="off"
          spellCheck={false}
          aria-label="Hľadať príkaz"
          value={query}
          onChange={(event) => {
            model.setQuery(event.target.value);
          }}
        />
      </div>
      <div className="pal-body" id={listId} role="listbox" aria-label="Výsledky">
        {groups.map((group) => (
          <div key={group.title} role="group" aria-label={group.title}>
            <div className="grp">{group.title}</div>
            {group.items.map((item) => (
              <PaletteRow
                key={itemKey(item)}
                id={optionId(item)}
                item={item}
                query={query}
                active={item === active}
                onHover={() => {
                  model.hover(item);
                }}
                onRun={() => {
                  model.run(item);
                }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="pal-foot">
        <span>
          <Kbd keys={['↑', '↓']} /> vybrať
        </span>
        <span>
          <Kbd keys={['↵']} /> otvoriť
        </span>
        <span>
          <Kbd keys={['Esc']} /> zavrieť
        </span>
      </div>
    </Sheet>
  );
}
