import { describeT3Failure, T3ClientError } from '@relay/agent-launch';
import type { LauncherFailure } from '@relay/shared/domain';

export const SIGN_IN_REQUIRED: LauncherFailure = {
  reason: 'sign-in-required',
  detail: 'Relay nie je prihlásený do T3 Code.',
};

export const toLauncherFailure = (error: unknown): LauncherFailure => {
  if (!(error instanceof T3ClientError)) {
    throw error;
  }
  const { reason, detail } = describeT3Failure(error);
  return { reason, detail };
};
