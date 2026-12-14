import { useRealtimeSync } from '@relay/client/react';
import { hashKey } from '@tanstack/react-query';
import { Screen } from '../../ui/Screen';
import { AccountErrorBanner } from '../accounts/AccountErrorBanner';
import { JournalRows } from '../compose/JournalRows';
import { useJournalRecovery } from '../compose/use-journal-recovery';
import { InboxHeader } from './InboxHeader';
import { InboxList } from './InboxList';
import { SyncStatus } from './SyncStatus';
import { useFirstSyncShown } from './use-first-sync';
import { useInboxParams } from './use-inbox-list';

export function InboxScreen() {
  useRealtimeSync();
  useJournalRecovery();
  const { view, params } = useInboxParams();
  const firstSyncShown = useFirstSyncShown(view, params);
  return (
    <Screen edges={['top', 'right', 'left']}>
      <InboxHeader />
      {firstSyncShown ? null : <SyncStatus />}
      <JournalRows />
      <AccountErrorBanner />
      <InboxList key={hashKey([params])} view={view} params={params} />
    </Screen>
  );
}
