import { useRealtimeSync } from '@relay/client/react';
import { hashKey } from '@tanstack/react-query';
import { Screen } from '../../ui/Screen';
import { InboxHeader } from './InboxHeader';
import { InboxList } from './InboxList';
import { useInboxParams } from './use-inbox-list';

export function InboxScreen() {
  useRealtimeSync();
  const { view, params } = useInboxParams();
  return (
    <Screen edges={['top', 'right', 'left']}>
      <InboxHeader />
      <InboxList key={hashKey([params])} view={view} params={params} />
    </Screen>
  );
}
