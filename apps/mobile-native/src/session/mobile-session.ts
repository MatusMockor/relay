import type { MailClient } from '@relay/client';
import type { CoreConnection } from '@relay/mobile-core';
import type { AppServices } from '../app/app-services';

export interface MobileSession {
  readonly client: MailClient;
  readonly services: AppServices;
  readonly connection: CoreConnection;
}
