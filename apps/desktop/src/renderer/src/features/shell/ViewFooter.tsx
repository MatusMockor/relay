import { Kbd } from '@relay/ui';
import { MOD } from '../../lib/platform-keys';
import { useUiStore } from '../../state/ui-store';
import { showsRowList } from './row-list';

const HINTS: readonly (readonly [string, readonly string[]])[] = [
  ['výber', ['↑', '↓']],
  ['otvoriť', ['↵']],
  ['prepnúť zdroj', [`${MOD}K`]],
];

export function ViewFooter() {
  const shown = useUiStore(showsRowList);
  if (!shown) {
    return null;
  }
  return (
    <footer className="a-hints" aria-label="Klávesy v zozname">
      {HINTS.map(([label, keys]) => (
        <span key={label}>
          <Kbd keys={keys} />
          {label}
        </span>
      ))}
    </footer>
  );
}
