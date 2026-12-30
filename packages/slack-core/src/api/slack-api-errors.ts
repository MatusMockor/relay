import {
  ChatRateLimitedError,
  ChatUnreachableError,
  DeliveryUncertainError,
  ForbiddenError,
  NotFoundError,
  ProviderError,
  ReauthorizationRequiredError,
} from '@relay/engine';
import { SOCKET_SCOPE } from '../manifest/slack-scopes';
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

const MISSING_SCOPE = 'missing_scope';
const SCOPE = /^[a-z]+(?:[._][a-z]+)*:[a-z]+(?:[._:][a-z]+)*$/;
const MAX_SCOPES_LENGTH = 200;

const scopesIn = (needed: string): readonly string[] =>
  needed
    .slice(0, MAX_SCOPES_LENGTH)
    .split(',')
    .map((scope) => scope.trim())
    .filter((scope) => SCOPE.test(scope));

const missingScopeMessage = (needed: string): string => {
  const scopes = scopesIn(needed);
  if (scopes.includes(SOCKET_SCOPE)) {
    return `Tokenu aplikácie chýba oprávnenie ${SOCKET_SCOPE}. Vytvor v Slack aplikácii nový token s týmto oprávnením.`;
  }
  const missing = scopes.length === 0 ? 'potrebné oprávnenie' : `oprávnenie ${scopes.join(', ')}`;
  return `Slack tokenu chýba ${missing}. Pridaj ho v nastavení svojej Slack aplikácie a nainštaluj ju znova.`;
};

export const slackApiError = (code: string, needed = ''): Error => {
  const cause = new SlackErrorCode(code);
  if (REAUTHORIZE.has(code)) {
    return new ReauthorizationRequiredError(SLACK_REAUTHORIZE_MESSAGE, { cause });
  }
  if (NOT_FOUND.has(code)) {
    return new NotFoundError('Slack', cause.code, { cause });
  }
  if (code === MISSING_SCOPE) {
    return new ForbiddenError(missingScopeMessage(needed), { cause });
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
