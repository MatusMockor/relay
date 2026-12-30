import { Kbd } from '@relay/ui';
import { MOD } from '../../lib/platform-keys';
import { openKeyOf } from '../../state/open-item';
import { useUiStore } from '../../state/ui-store';

const HINTS: readonly (readonly [string, readonly string[]])[] = [
  ['výber', ['↑', '↓']],
  ['otvoriť', ['↵']],
  ['prepnúť zdroj', [`${MOD}K`]],
];

export function ViewFooter() {
  const shown = useUiStore(
    (state) =>
      openKeyOf(state) === null && (state.folder.kind === 'next' || state.folder.kind === 'agents'),
  );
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
