import type { AccountScope } from '@relay/client';
import type { MailView } from '@relay/client/mobile';
import type { FolderRefreshRequest, RefreshableRole } from '@relay/shared';

const VIEW_ROLES: Readonly<Record<MailView, RefreshableRole>> = {
  inbox: 'inbox',
  reminders: 'inbox',
  done: 'inbox',
  archive: 'archive',
  sent: 'sent',
  spam: 'spam',
  trash: 'trash',
};

export const refreshRequestFor = (view: MailView, scope: AccountScope): FolderRefreshRequest => {
  const role = VIEW_ROLES[view];
  if (scope === 'all') {
    return { role };
  }
  return { role, accountIds: [scope] };
};
