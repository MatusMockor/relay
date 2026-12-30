import type { LaunchRecord } from '@relay/agent-launch';
import { choice, container } from './source-fixtures';

export const LAUNCHED_AT = '2026-12-29T10:00:00.000Z';

export const startedLaunch = (
  requestKey: string,
  overrides: Partial<LaunchRecord> = {},
): LaunchRecord => ({
  requestKey,
  sourceFingerprint: 'source-1',
  container,
  choice,
  remember: false,
  outcome: {
    status: 'started',
    environmentId: 'env-1',
    threadId: `thread-${requestKey}`,
    url: `https://t3.example.test/threads/env-1/thread-${requestKey}`,
  },
  isFollowUpPending: false,
  createdAt: LAUNCHED_AT,
  ...overrides,
});
