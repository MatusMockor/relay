import type { SplitEntry } from '@relay/shared';
import { type MailView, useMobileUi } from '../state/mobile-ui-store';
import { InboxTabs } from './InboxTabs';
import { mailListParams } from './mail-list-params';
import { MAIL_VIEW_META } from './mail-views';
import { MailHeader } from './MailHeader';
import { RowViewProvider } from './row-view';
import { ThreadRow } from './ThreadRow';
import { ThreadRows } from './ThreadRows';
import { useValidScope } from './use-account-scope';
import { useInboxSplit } from './use-inbox-split';

const emptyTextOf = (view: MailView, split: SplitEntry | null): string =>
  view === 'inbox' && split !== null
    ? `V splite ${split.name} je všetko vybavené.`
    : MAIL_VIEW_META[view].emptyText;

export function MailScreen() {
  const view = useMobileUi((state) => state.view);
  const openThread = useMobileUi((state) => state.openThread);
  const scope = useValidScope();
  const { splits, split } = useInboxSplit(scope);
  const splitId = split?.id ?? null;
  return (
    <RowViewProvider value={view}>
      <MailHeader />
      {view === 'inbox' ? <InboxTabs scope={scope} splits={splits} selected={splitId} /> : null}
      <ThreadRows
        params={mailListParams({ view, scope, splitId })}
        emptyText={emptyTextOf(view, split)}
        renderRow={(thread) => (
          <ThreadRow
            thread={thread}
            onOpen={() => {
              openThread(thread.id, 'mail');
            }}
          />
        )}
      />
    </RowViewProvider>
  );
}
