import { SnowflakeSchema } from '../../config/bridge-env';
import type { ApplicationOwner } from '../../setup';
import type { Dialog } from './dialog';

const OWNER_ID_HELP = [
  'Zadaj svoje ID používateľa Discordu. Iba tento účet bude môcť službu používať.',
  'V Discorde zapni Nastavenia > Rozšírené > Režim vývojára, klikni pravým na svoj profil a zvoľ Kopírovať ID používateľa.',
].join('\n');

const describeOwner = (owner: ApplicationOwner): string => {
  if (owner.kind === 'user') {
    return `Vlastník aplikácie: ${owner.name}, ID ${owner.id}`;
  }
  if (owner.kind === 'team') {
    return `Aplikáciu vlastní tím ${owner.name}, preto sa tvoj účet nedá zistiť.`;
  }
  return 'Discord neuviedol vlastníka aplikácie.';
};

const isUserId = (value: string | null): value is string =>
  SnowflakeSchema.safeParse(value).success;

const askOwnerId = async (dialog: Dialog): Promise<string | null> => {
  dialog.tell(OWNER_ID_HELP);
  for (let attempt = 0; attempt < dialog.maxAttempts; attempt += 1) {
    const ownerId = await dialog.ask('ID používateľa: ');
    if (isUserId(ownerId)) {
      return ownerId;
    }
    dialog.tell('ID používateľa má 17 až 20 číslic.');
  }
  return null;
};

export const chooseOwner = async (
  dialog: Dialog,
  owner: ApplicationOwner,
  storedOwnerId: string | null,
): Promise<string | null> => {
  dialog.tell(describeOwner(owner));
  const foundId = owner.kind === 'user' ? owner.id : null;
  if (
    isUserId(storedOwnerId) &&
    storedOwnerId !== foundId &&
    (await dialog.confirm(`Ponechať používateľa z nastavenia, ID ${storedOwnerId}?`, true))
  ) {
    return storedOwnerId;
  }
  if (foundId !== null && (await dialog.confirm('Si to ty?', true))) {
    return foundId;
  }
  return askOwnerId(dialog);
};
