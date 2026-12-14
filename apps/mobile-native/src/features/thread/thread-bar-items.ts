import { DELETE_FOREVER_LABEL, type ThreadActionId } from '@relay/client/mobile';
import type { SFSymbol } from 'expo-symbols';

export interface ThreadBarItem {
  readonly label: string;
  readonly title: string;
  readonly symbol: SFSymbol;
  readonly destructive?: boolean;
}

export const THREAD_BAR_ITEMS: Readonly<Record<ThreadActionId, ThreadBarItem>> = {
  done: { label: 'Hotovo', title: 'Hotovo', symbol: 'checkmark.circle' },
  remind: { label: 'Pripomenúť', title: 'Pripomenúť', symbol: 'clock' },
  return: { label: 'Vrátiť do Doručenej pošty', title: 'Vrátiť', symbol: 'tray.and.arrow.down' },
  trash: { label: 'Do koša', title: 'Kôš', symbol: 'trash', destructive: true },
  deleteForever: {
    label: DELETE_FOREVER_LABEL,
    title: DELETE_FOREVER_LABEL,
    symbol: 'xmark.bin',
    destructive: true,
  },
  reply: { label: 'Odpovedať', title: 'Odpovedať', symbol: 'arrowshape.turn.up.left.fill' },
};
