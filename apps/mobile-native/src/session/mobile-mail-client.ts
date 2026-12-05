import { type MailClient, MailClientError } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import type { RelayBridge } from '@relay/shared';

const DOWNLOAD_UNSUPPORTED = 'Sťahovanie príloh v telefóne nie je dostupné.';

export const mobileMailClient = (bridge: RelayBridge): MailClient => ({
  ...createLocalMailClient(bridge),
  downloadAttachment: () =>
    Promise.reject(new MailClientError({ code: 'not_implemented', message: DOWNLOAD_UNSUPPORTED })),
});
