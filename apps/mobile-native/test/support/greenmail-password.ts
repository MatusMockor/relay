import type { GreenMailAccount } from '@relay/local-runtime/testing';
import { createGreenMailMailbox } from './greenmail-mailbox';

export const rotateGreenMailPassword = async (
  account: GreenMailAccount,
  nextPassword: string,
): Promise<GreenMailAccount> => {
  await account.remove();
  return createGreenMailMailbox(account.email, nextPassword);
};
