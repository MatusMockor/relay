import { isControlTarget } from '../keyboard/focus-target';
import { ignoreHeldEnter } from '../search/held-enter';
import { closeCommandPalette, type CommandPaletteModel } from './use-command-palette';

export const commandPaletteKeyHandler =
  ({ active, move, run }: CommandPaletteModel) =>
  (event: KeyboardEvent): boolean => {
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      closeCommandPalette();
      return true;
    }
    const down = event.key === 'ArrowDown' || (event.ctrlKey && event.key === 'n');
    const up = event.key === 'ArrowUp' || (event.ctrlKey && event.key === 'p');
    if (down || up) {
      event.preventDefault();
      move(down ? 1 : -1);
      return true;
    }
    if (event.key !== 'Enter') {
      return false;
    }
    if (event.repeat) {
      event.preventDefault();
      return true;
    }
    if (isControlTarget(event.target)) {
      return false;
    }
    event.preventDefault();
    ignoreHeldEnter();
    run(active);
    return true;
  };
