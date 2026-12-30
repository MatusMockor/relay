import { Icon, Kbd, Overlay } from '@relay/ui';
import { useId, useState } from 'react';
import { useSourceVisible } from '../../data/hooks/use-source-visibility';
import { setUi } from '../../state/ui-store';
import { isControlTarget } from '../keyboard/focus-target';
import { openThread } from '../mail/navigation';
import { searchEverywhereFor } from '../search/search-actions';
import { useActiveOptionScroll } from '../search/use-active-option-scroll';
import { itemKey, paletteGroups, type PaletteItem } from './palette-items';
import { PaletteRow } from './PaletteRow';
import { useCommands } from './use-commands';
import { useThreadMatches } from './use-thread-matches';

const close = (): void => {
  setUi({ overlay: null });
};

const run = (item: PaletteItem | undefined): void => {
  if (item === undefined) {
    return;
  }
  if (item.kind === 'search') {
    searchEverywhereFor(item.query);
    return;
  }
  close();
  if (item.kind === 'command') {
    item.command.run();
    return;
  }
  openThread(item.thread.id);
};

export function CommandPalette() {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [followActive, setFollowActive] = useState(false);
  const commands = useCommands();
  const threads = useThreadMatches(query, useSourceVisible('mail'));
  const groups = paletteGroups(commands, threads, query);
  const items = groups.flatMap((group) => group.items);
  const idOf = (item: PaletteItem): string => `${listId}-${itemKey(item)}`;
  const active = items[cursor];
  useActiveOptionScroll(followActive && active !== undefined ? idOf(active) : undefined);
  const onKey = (event: KeyboardEvent) => {
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      close();
      return true;
    }
    const down = event.key === 'ArrowDown' || (event.ctrlKey && event.key === 'n');
    const up = event.key === 'ArrowUp' || (event.ctrlKey && event.key === 'p');
    if (down || up) {
      event.preventDefault();
      setFollowActive(true);
      setCursor((value) => Math.max(0, Math.min(items.length - 1, value + (down ? 1 : -1))));
      return true;
    }
    if (event.key === 'Enter' && !isControlTarget(event.target)) {
      event.preventDefault();
      run(active);
      return true;
    }
    return false;
  };
  return (
    <Overlay onClose={close} onKey={onKey}>
      <div className="surface pal" role="dialog" aria-modal="true" aria-label="Príkazy">
        <div className="pal-in">
          <Icon name="search" />
          <input
            autoFocus
            id="pal-q"
            placeholder="Prepnúť zdroj, spustiť príkaz alebo hľadať…"
            autoComplete="off"
            spellCheck={false}
            aria-label="Hľadať príkaz"
            aria-controls={listId}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setCursor(0);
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
                  id={idOf(item)}
                  item={item}
                  query={query}
                  active={item === active}
                  onHover={() => {
                    setFollowActive(false);
                    setCursor(items.indexOf(item));
                  }}
                  onRun={() => {
                    run(item);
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
      </div>
    </Overlay>
  );
}
