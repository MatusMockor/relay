import { T3ClientError } from '@relay/agent-launch';

export type LoadFailure = 'sign-in-required' | 'unavailable';

export const loadFailureOf = (error: unknown): LoadFailure => {
  if (error instanceof T3ClientError && error.failure.kind === 'sign-in-required') {
    return 'sign-in-required';
  }
  return 'unavailable';
};
