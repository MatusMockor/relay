import { plural } from '@relay/client';
import type { Address, Message } from '@relay/shared';
import { emailKey, isOwnAddress, isOwnMessage } from './own-emails';

const SHOWN = 2;

const nameOf = ({ name, email }: Address): string => name ?? email;

export const senderLabel = (message: Message, ownEmails: ReadonlySet<string>): string => {
  if (isOwnMessage(message, ownEmails)) {
    return 'Ty';
  }
  return message.from === null ? 'Neznámy odosielateľ' : nameOf(message.from);
};

export const recipientsLabel = (
  { to, cc, bcc }: Message,
  ownEmails: ReadonlySet<string>,
): string | null => {
  const all = [...to, ...cc, ...bcc];
  const keys = all.map(({ email }) => emailKey(email));
  const unique = all.filter(({ email }, index) => keys.indexOf(emailKey(email)) === index);
  const others = unique.filter((address) => !isOwnAddress(address, ownEmails));
  const names = [
    ...(others.length < unique.length ? ['ty'] : []),
    ...others.map((address) => nameOf(address)),
  ];
  if (names.length === 0) {
    return null;
  }
  const hidden = names.length - SHOWN;
  const shown = `Komu: ${names.slice(0, SHOWN).join(', ')}`;
  return hidden > 0
    ? `${shown} a ${String(hidden)} ${plural(hidden, 'ďalší', 'ďalší', 'ďalších')}`
    : shown;
};
