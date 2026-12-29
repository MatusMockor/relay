import { describeError } from '@relay/client';
import { useCallback, useState } from 'react';
import { useDiscordLaunchRefresh } from './use-discord-launch';

export interface Task {
  readonly pending: boolean;
  readonly failure: string | null;
  readonly run: (work: () => Promise<string | null>) => Promise<void>;
}

export const useTask = (): Task => {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const refresh = useDiscordLaunchRefresh();
  const run = useCallback(
    async (work: () => Promise<string | null>): Promise<void> => {
      setPending(true);
      setFailure(null);
      setFailure(await work().catch(describeError));
      setPending(false);
      refresh();
    },
    [refresh],
  );
  return { pending, failure, run };
};
