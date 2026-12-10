import { ProviderError } from '@relay/engine';
import type { ImapFlow } from 'imapflow';

const COMMAND = 'UID EXPUNGE';

const release = (response: unknown): void => {
  const next: unknown =
    typeof response === 'object' && response !== null ? Reflect.get(response, 'next') : undefined;
  if (typeof next === 'function') {
    Reflect.apply(next, response, []);
  }
};

export const uidExpunge = async (client: ImapFlow, range: string): Promise<void> => {
  const exec: unknown = Reflect.get(client, 'exec');
  if (typeof exec !== 'function') {
    throw new ProviderError('IMAP client cannot send UID EXPUNGE');
  }
  const response: unknown = await Reflect.apply(exec, client, [
    COMMAND,
    [{ type: 'SEQUENCE', value: range }],
  ]);
  release(response);
};
