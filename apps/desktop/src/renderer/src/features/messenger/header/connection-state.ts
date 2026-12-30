import type { ChatConnection } from '@relay/shared';
import type { StatusTone } from '@relay/ui';
import { CHAT_LATE_TEXT } from '../../sources/use-chat-outage';

export interface ConnectionState {
  readonly tone: StatusTone;
  readonly label: string;
}

export const connectionState = (
  { status }: Pick<ChatConnection, 'status'>,
  outage: string | null,
): ConnectionState => {
  if (status === 'error') {
    return { tone: 'bad', label: 'Nepripojené' };
  }
  if (outage === null) {
    return { tone: 'ok', label: 'Pripojené' };
  }
  return outage === CHAT_LATE_TEXT
    ? { tone: 'warn', label: 'Správy meškajú' }
    : { tone: 'warn', label: 'Pripája sa' };
};
