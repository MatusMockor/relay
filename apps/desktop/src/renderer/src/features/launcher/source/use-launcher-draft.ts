import { MailClientError } from '@relay/client';
import { messageBodyQuery, useChatClient, useClient } from '@relay/client/react';
import type { LauncherSource } from '@relay/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LauncherClient } from '../launcher-client';
import type { LauncherOpening, LauncherTarget } from '../launcher-store';
import type { LaunchScope } from './launch-scope';
import { loadMailSource } from './mail-source';
import { loadSlackSource } from './slack-source';

export const ONCE = {
  staleTime: Infinity,
  retry: false,
  networkMode: 'always',
  refetchOnReconnect: false,
  refetchOnWindowFocus: false,
} as const;

const useSourceLoader = () => {
  const mail = useClient();
  const chat = useChatClient();
  const queryClient = useQueryClient();
  return (target: LauncherTarget, scope: LaunchScope): Promise<LauncherSource> => {
    if (target.kind === 'mail') {
      return loadMailSource(
        mail,
        (messageId) => queryClient.fetchQuery(messageBodyQuery(mail, messageId)),
        target.threadId,
      );
    }
    if (chat === null) {
      return Promise.reject(
        new MailClientError({ code: 'not_found', message: 'Slack v Relay nie je zapnutý.' }),
      );
    }
    return loadSlackSource(chat, target.message, scope);
  };
};

export const useLauncherDraft = (
  client: LauncherClient,
  { id, target }: LauncherOpening,
  scope: LaunchScope,
) => {
  const load = useSourceLoader();
  return useQuery({
    ...ONCE,
    queryKey: ['launcher', 'draft', id, scope],
    queryFn: async () => client.open(await load(target, scope)),
  });
};
