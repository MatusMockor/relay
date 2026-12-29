import { create } from 'zustand';
import { discordFolder } from '../../state/folders';
import { selectFolder } from '../mail/navigation';

interface DiscordPick {
  readonly shortcutId: string | null;
  readonly turn: number;
}

const usePickStore = create<DiscordPick>(() => ({ shortcutId: null, turn: 0 }));
let takenTurn = 0;

export const openDiscordShortcut = (shortcutId: string): void => {
  usePickStore.setState(({ turn }) => ({ shortcutId, turn: turn + 1 }));
  selectFolder(discordFolder(shortcutId));
};

export const useDiscordPickTurn = (shortcutId: string): number =>
  usePickStore((pick) => (pick.shortcutId === shortcutId ? pick.turn : 0));

export const takeDiscordPick = (shortcutId: string): boolean => {
  const pick = usePickStore.getState();
  if (pick.shortcutId !== shortcutId || pick.turn === takenTurn) {
    return false;
  }
  takenTurn = pick.turn;
  return true;
};
