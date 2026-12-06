import type { MailPageRequest, MailPageResult } from '@relay/mobile-core';

export interface MailPages {
  page(request: MailPageRequest): Promise<MailPageResult>;
}
