import type { DiscordLaunchFound, DiscordLaunchVerifyInput } from '@relay/shared';
import { useState } from 'react';
import { showToast } from '../../state/toast-store';
import type { DiscordLaunchClient } from './discord-launch-client';
import { type PendingReplacement, VERIFY_FAILURES } from './verification-labels';
import { useTask } from './use-task';

export const useVerification = (client: Pick<DiscordLaunchClient, 'verify' | 'save'>) => {
  const task = useTask();
  const [found, setFound] = useState<DiscordLaunchFound | null>(null);
  const [replacement, setReplacement] = useState<PendingReplacement | null>(null);
  const reset = () => {
    setFound(null);
    setReplacement(null);
  };
  const verify = (input: DiscordLaunchVerifyInput) =>
    task.run(async () => {
      reset();
      const result = await client.verify(input);
      if (result.status === 'failed') {
        return VERIFY_FAILURES[result.reason];
      }
      setFound(result);
      return null;
    });
  const save = (ownerId: string | null, confirmed = false) => {
    if (found === null) {
      return;
    }
    const { verificationId } = found;
    setReplacement(null);
    void task.run(async () => {
      const result = await client.save({ verificationId, ownerId, confirmed });
      if (result.status === 'confirmation-required') {
        setReplacement({ ownerId, changes: result.changes });
        return null;
      }
      reset();
      showToast('Discord aplikácia je uložená.');
      return null;
    });
  };
  return {
    pending: task.pending,
    failure: task.failure,
    found,
    replacement,
    verify,
    save,
    reset,
    keep: () => {
      setReplacement(null);
    },
  };
};

export type Verification = ReturnType<typeof useVerification>;
