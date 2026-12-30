import type { LauncherConnection, LauncherSignInInput } from '@relay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LauncherAccountClient } from '../launcher-client';
import { useAbandonedSignIn } from './use-abandoned-sign-in';

export const useLauncherConnection = (
  client: LauncherAccountClient,
  scope = 'launcher',
  onSignedIn?: () => void,
) => {
  const queryKey = [scope, 'connection'];
  const queryClient = useQueryClient();
  const store = (connection: LauncherConnection) => {
    queryClient.setQueryData(queryKey, connection);
  };
  const connection = useQuery({
    queryKey,
    queryFn: () => client.connection(),
    staleTime: 0,
    networkMode: 'always',
  });
  const track = useAbandonedSignIn(client);
  const signIn = useMutation({
    mutationFn: (input: LauncherSignInInput) => track(client.signIn(input)),
    networkMode: 'always',
    gcTime: 0,
    onSuccess: (result) => {
      if (result.status !== 'signed-in') {
        return;
      }
      store(result.connection);
      queryClient.removeQueries({ queryKey: [scope, 'options'] });
      queryClient.removeQueries({ queryKey: [scope, 'catalog'] });
      void queryClient.invalidateQueries({ queryKey: [scope, 'models'] });
      onSignedIn?.();
    },
  });
  const signOut = useMutation({
    mutationFn: () => client.signOut(),
    networkMode: 'always',
    onSuccess: (result) => {
      store(result.connection);
    },
  });
  return { connection, signIn, signOut };
};
