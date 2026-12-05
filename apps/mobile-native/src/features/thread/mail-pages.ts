import type { MailPageResult, MobileRequest } from '@relay/mobile-core';

export interface MailPages {
  page(request: MobileRequest): Promise<MailPageResult>;
}
