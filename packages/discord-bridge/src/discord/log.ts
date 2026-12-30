import type { LaunchFailureReason } from '@relay/agent-launch';
import type { OriginRefusal } from './interaction/component-origin';
import type { AccessRefusal } from './interaction/access-guard';
import type { GatewayFatalReason } from './gateway/gateway-failure';
import type { AddRefusalReason } from './projects/project-adding';

export interface FailureSummary {
  name: string;
  code: string | number | null;
  status: number | null;
}

export type DiscordLogEvent =
  | { event: 'gateway-ready' }
  | { event: 'gateway-resumed' }
  | { event: 'gateway-closed'; code: number }
  | { event: 'gateway-socket-error'; failure: FailureSummary }
  | { event: 'gateway-retry'; delayMs: number; failure: FailureSummary | null }
  | { event: 'gateway-identify-wait'; until: string }
  | { event: 'gateway-limit-unknown'; failure: FailureSummary }
  | { event: 'gateway-fatal'; reason: GatewayFatalReason }
  | {
      event: 'interaction-refused';
      interactionId: string;
      userId: string | null;
      applicationId: string;
      reason: AccessRefusal;
    }
  | { event: 'component-refused'; interactionId: string; reason: OriginRefusal }
  | { event: 'work-abandoned'; count: number }
  | { event: 'interaction-malformed'; interactionId: string | null }
  | { event: 'interaction-failed'; interactionId: string; failure: FailureSummary }
  | { event: 'directory-failed'; failure: FailureSummary }
  | { event: 'project-added'; status: 'added' | 'existing' }
  | { event: 'project-add-failed'; reason: AddRefusalReason }
  | { event: 'project-add-crashed'; failure: FailureSummary }
  | { event: 'launch-started'; draftId: string; threadId: string }
  | { event: 'launch-found'; draftId: string; threadId: string }
  | { event: 'launch-check-failed'; draftId: string; failure: FailureSummary }
  | { event: 'launch-failed'; draftId: string; reason: LaunchFailureReason }
  | { event: 'launch-crashed'; draftId: string; failure: FailureSummary }
  | { event: 'launch-result-undelivered'; draftId: string; failure: FailureSummary }
  | {
      event: 'persistence-failed';
      step:
        | 'load-preference'
        | 'default-model'
        | 'last-used'
        | 'remember'
        | 'archive'
        | 'details'
        | 'follow-up'
        | 'identify-count';
      failure: FailureSummary;
    };

export interface DiscordLog {
  write(event: DiscordLogEvent): void;
}

const isCode = (value: unknown): value is string | number =>
  typeof value === 'string' || typeof value === 'number';

export const summarizeFailure = (error: unknown): FailureSummary => {
  if (!(error instanceof Error)) {
    return { name: 'UnknownError', code: null, status: null };
  }
  const code = 'code' in error && isCode(error.code) ? error.code : null;
  const status = 'status' in error && typeof error.status === 'number' ? error.status : null;
  return { name: error.constructor.name, code, status };
};
