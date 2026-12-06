import { mailListParams, type MailView } from '@relay/client/mobile';
import type { SplitEntry, ThreadId, ThreadSummary } from '@relay/shared';
import { useCallback, useState } from 'react';
import { useMobileUi } from '../state/mobile-ui-store';
import { useMobileMailActions } from './actions/use-mobile-mail-actions';
import { ComposeButton } from './ComposeButton';
import { InboxReminder } from './InboxReminder';
import { InboxTabs } from './InboxTabs';
import { MAIL_VIEW_META } from './mail-views';
import { MailHeader } from './MailHeader';
import { RowViewProvider } from './row-view';
import { SwipeRow } from './SwipeRow';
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
  const { done, remind } = useMobileMailActions();
  const [reminding, setReminding] = useState<ThreadId | null>(null);
  const closeReminder = useCallback(() => {
    setReminding(null);
  }, []);
  const splitId = split?.id ?? null;
  const params = mailListParams({ view, scope, splitId });
  const renderRow = (thread: ThreadSummary) => {
    const onOpen = () => {
      openThread(thread.id, 'mail');
    };
    if (view !== 'inbox') {
      return <ThreadRow thread={thread} onOpen={onOpen} />;
    }
    return (
      <SwipeRow
        thread={thread}
        onOpen={onOpen}
        onDone={() => {
          done(thread);
        }}
        onRemind={() => {
          setReminding(thread.id);
        }}
      />
    );
  };
  return (
    <RowViewProvider value={view}>
      <MailHeader />
      {view === 'inbox' ? <InboxTabs scope={scope} splits={splits} selected={splitId} /> : null}
      <ComposeButton />
      <ThreadRows params={params} emptyText={emptyTextOf(view, split)} renderRow={renderRow} />
      {reminding === null ? null : (
        <InboxReminder
          params={params}
          threadId={reminding}
          onPick={remind}
          onClose={closeReminder}
        />
      )}
    </RowViewProvider>
  );
}
