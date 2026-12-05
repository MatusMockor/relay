import { useClient } from '@relay/client/react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { z } from 'zod';
import { MAIL_PAGE_ROOT } from './use-mail-page';

const OfflinePageSchema = z.object({ status: z.literal('offline') });

export const useRefreshOfflinePages = (): void => {
  const client = useClient();
  const queryClient = useQueryClient();
  useEffect(
    () =>
      client.subscribe((event) => {
        if (event.type !== 'account.status' || event.data.status !== 'connected') {
          return;
        }
        void queryClient.invalidateQueries({
          queryKey: MAIL_PAGE_ROOT,
          predicate: (query) => OfflinePageSchema.safeParse(query.state.data).success,
        });
      }),
    [client, queryClient],
  );
};
