import { useRealtimeSync } from '@relay/client/react';
import { hashKey } from '@tanstack/react-query';
import { Screen } from '../../ui/Screen';
import { AccountErrorBanner } from '../accounts/AccountErrorBanner';
import { JournalRows } from '../compose/JournalRows';
import { useJournalRecovery } from '../compose/use-journal-recovery';
import { InboxHeader } from './InboxHeader';
import { InboxList } from './InboxList';
import { SyncStatus } from './SyncStatus';
import { useInboxParams } from './use-inbox-list';

export function InboxScreen() {
  useRealtimeSync();
  useJournalRecovery();
  const { view, params } = useInboxParams();
  return (
    <Screen edges={['top', 'right', 'left']}>
      <InboxHeader />
      <SyncStatus />
      <JournalRows />
      <AccountErrorBanner />
      <InboxList key={hashKey([params])} view={view} params={params} />
    </Screen>
  );
}
