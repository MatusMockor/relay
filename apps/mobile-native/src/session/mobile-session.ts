import type { MailClient } from '@relay/client';
import type { CoreConnection } from '@relay/mobile-core';

export interface MobileSession {
  readonly client: MailClient;
  readonly connection: CoreConnection;
}
