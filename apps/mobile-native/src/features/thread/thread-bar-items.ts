import { DELETE_FOREVER_LABEL, type ThreadActionId } from '@relay/client/mobile';
import type { SFSymbol } from 'expo-symbols';

export interface ThreadBarItem {
  readonly label: string;
  readonly title: string;
  readonly symbol: SFSymbol;
}

export const THREAD_BAR_ITEMS: Readonly<Record<ThreadActionId, ThreadBarItem>> = {
  done: { label: 'Hotovo', title: 'Hotovo', symbol: 'checkmark.circle' },
  remind: { label: 'Pripomenúť', title: 'Pripomenúť', symbol: 'clock' },
  return: { label: 'Vrátiť do Doručenej pošty', title: 'Vrátiť', symbol: 'tray.and.arrow.down' },
  trash: { label: 'Do koša', title: 'Do koša', symbol: 'trash' },
  deleteForever: { label: DELETE_FOREVER_LABEL, title: DELETE_FOREVER_LABEL, symbol: 'xmark.bin' },
  reply: { label: 'Odpovedať', title: 'Odpovedať', symbol: 'arrowshape.turn.up.left.fill' },
};
