import type { Address, Message } from '@relay/shared';

export const emailKey = (email: string): string => email.trim().toLowerCase();

export const isOwnAddress = (address: Address, ownEmails: ReadonlySet<string>): boolean => {
  const key = emailKey(address.email);
  return [...ownEmails].some((email) => emailKey(email) === key);
};

export const isOwnMessage = (
  { from }: Pick<Message, 'from'>,
  ownEmails: ReadonlySet<string>,
): boolean => from !== null && isOwnAddress(from, ownEmails);
