import type { LauncherConnection, LauncherSignInInput } from '@relay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LauncherClient } from '../launcher-client';

const CONNECTION_QUERY = ['launcher', 'connection'] as const;

export const useLauncherConnection = (client: LauncherClient) => {
  const queryClient = useQueryClient();
  const store = (connection: LauncherConnection) => {
    queryClient.setQueryData(CONNECTION_QUERY, connection);
  };
  const connection = useQuery({
    queryKey: CONNECTION_QUERY,
    queryFn: () => client.connection(),
    staleTime: 0,
    networkMode: 'always',
  });
  const signIn = useMutation({
    mutationFn: (input: LauncherSignInInput) => client.signIn(input),
    networkMode: 'always',
    gcTime: 0,
    onSuccess: (result) => {
      if (result.status === 'signed-in') {
        store(result.connection);
      }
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
