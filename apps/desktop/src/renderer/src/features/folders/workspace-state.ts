import type { ChatConnection } from '@relay/shared';
import { CHAT_LATE_TEXT } from '../sources/use-chat-outage';

export interface WorkspaceState {
  readonly tone: 'ok' | 'wait' | 'bad';
  readonly label: string;
  readonly detail: string | null;
}

export const workspaceStateOf = (
  { status, lastError }: Pick<ChatConnection, 'status' | 'lastError'>,
  outage: string | null,
): WorkspaceState => {
  if (status === 'error') {
    return {
      tone: 'bad',
      label: 'Chyba pripojenia',
      detail: lastError ?? 'Pripojenie nefunguje',
    };
  }
  if (outage === null) {
    return { tone: 'ok', label: 'Pripojené', detail: null };
  }
  return {
    tone: 'wait',
    label: outage === CHAT_LATE_TEXT ? 'Správy meškajú' : 'Odpojené',
    detail: outage,
  };
};
