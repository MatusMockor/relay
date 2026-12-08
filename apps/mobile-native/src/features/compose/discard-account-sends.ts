import type { AccountId } from '@relay/shared';
import { retireOpenCard } from './open-cards';
import type { SendServices } from './send-services';

const discardSend = async (sends: SendServices, id: string): Promise<void> => {
  await sends.journal.remove(id).catch((error: unknown) => {
    sends.log(`The send ${id} of a removed account could not be discarded: ${String(error)}`);
  });
  sends.checks.drop(id);
  retireOpenCard(id);
};

export const discardAccountSends = async (
  sends: SendServices,
  accountId: AccountId,
): Promise<void> => {
  sends.queued.cancelAccount(accountId);
  const listed = await sends.journal.list().catch((error: unknown) => {
    sends.log(`The sends of a removed account could not be listed: ${String(error)}`);
    return null;
  });
  const owned = (listed?.entries ?? []).filter(({ draft }) => draft.accountId === accountId);
  await Promise.all(owned.map(({ id }) => discardSend(sends, id)));
};
