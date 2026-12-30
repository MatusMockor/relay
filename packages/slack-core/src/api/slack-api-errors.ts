import {
  ChatRateLimitedError,
  ChatUnreachableError,
  DeliveryUncertainError,
  ForbiddenError,
  NotFoundError,
  ProviderError,
  ReauthorizationRequiredError,
} from '@relay/engine';
import { SlackErrorCode } from './slack-error-code';

export const SLACK_UNREACHABLE_MESSAGE = 'Slack je nedostupný. Skontroluj pripojenie.';
export const SLACK_INVALID_MESSAGE = 'Slack vrátil neplatnú odpoveď.';
export const SLACK_UNCERTAIN_MESSAGE =
  'Slack nepotvrdil odoslanie. Správa mohla, ale nemusela byť odoslaná.';
export const SLACK_REAUTHORIZE_MESSAGE =
  'Slack odmietol prihlasovacie údaje. Pripoj workspace znova.';

const REAUTHORIZE: ReadonlySet<string> = new Set([
  'account_inactive',
  'invalid_auth',
  'not_authed',
  'token_expired',
  'token_revoked',
]);

const NOT_FOUND: ReadonlySet<string> = new Set([
  'channel_not_found',
  'file_deleted',
  'file_not_found',
  'message_not_found',
  'thread_not_found',
  'user_not_found',
]);

const NOT_ALLOWED: ReadonlySet<string> = new Set([
  'access_denied',
  'cant_delete_message',
  'cant_update_message',
  'edit_window_closed',
  'ekm_access_denied',
  'enterprise_is_restricted',
  'is_archived',
  'missing_scope',
  'no_permission',
  'not_allowed_token_type',
  'not_in_channel',
  'team_access_not_granted',
  'thread_locked',
]);

const RATE_LIMITED: ReadonlySet<string> = new Set(['rate_limited', 'ratelimited']);

const SERVER_FAILED: ReadonlySet<string> = new Set([
  'fatal_error',
  'internal_error',
  'service_unavailable',
]);

export const rateLimited = (retryAfterMs: number): ChatRateLimitedError =>
  new ChatRateLimitedError(
    'Slack dočasne obmedzil počet požiadaviek, skús to znova o chvíľu.',
    retryAfterMs,
  );

export class SlackUnavailableError extends ChatUnreachableError {}

export class SlackNotSentError extends ChatUnreachableError {}

export const isServerFailure = (code: string): boolean => SERVER_FAILED.has(code);

export const isRateLimitCode = (code: string): boolean => RATE_LIMITED.has(code);

export const slackApiError = (code: string): Error => {
  const cause = new SlackErrorCode(code);
  if (REAUTHORIZE.has(code)) {
    return new ReauthorizationRequiredError(SLACK_REAUTHORIZE_MESSAGE, { cause });
  }
  if (NOT_FOUND.has(code)) {
    return new NotFoundError('Slack', cause.code, { cause });
  }
  if (NOT_ALLOWED.has(code) || code.startsWith('restricted_action')) {
    return new ForbiddenError(`Slack túto akciu nepovolil (${cause.code}).`, { cause });
  }
  return new ProviderError(`Slack požiadavku odmietol (${cause.code}).`, { cause });
};

export const uncertainDelivery = (): DeliveryUncertainError =>
  new DeliveryUncertainError(SLACK_UNCERTAIN_MESSAGE);

export const slackUnreachable = (): SlackUnavailableError =>
  new SlackUnavailableError(SLACK_UNREACHABLE_MESSAGE);

export const slackTransferFailed = (): ProviderError =>
  new ProviderError(SLACK_UNREACHABLE_MESSAGE);
