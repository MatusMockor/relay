import { ProviderError } from '@relay/engine';
import { GOOGLE_TOKEN_ENDPOINT, type GoogleOAuthClientConfig } from './google-oauth-config';
import {
  GoogleTokenErrorSchema,
  GoogleTokenResponseSchema,
  type GoogleTokenResponse,
} from './google-token-response';
import { fetchTokenTransport, type TokenTransport } from './token-transport';

const REJECTED_GRANTS = new Set(['invalid_grant', 'unauthorized_client', 'invalid_client']);

const KNOWN_OAUTH_ERRORS = new Set([
  ...REJECTED_GRANTS,
  'invalid_request',
  'unsupported_grant_type',
  'invalid_scope',
  'access_denied',
]);

export class GoogleTokenRejectedError extends ProviderError {
  constructor(readonly reason: string) {
    super(`Google token request failed: ${reason}`);
  }
}

const isSuccess = (status: number): boolean => status >= 200 && status < 300;

const failureReason = (status: number, body: unknown): string => {
  const parsed = GoogleTokenErrorSchema.safeParse(body);
  if (parsed.success && KNOWN_OAUTH_ERRORS.has(parsed.data.error)) {
    return parsed.data.error;
  }
  return `HTTP ${String(status)}`;
};

export const requestGoogleToken = async (
  config: GoogleOAuthClientConfig,
  grant: Readonly<Record<string, string>>,
  transport: TokenTransport = fetchTokenTransport(),
): Promise<GoogleTokenResponse> => {
  const form: Record<string, string> = { client_id: config.clientId, ...grant };
  if (config.clientSecret) {
    form.client_secret = config.clientSecret;
  }
  const response = await transport.postForm(config.tokenEndpoint ?? GOOGLE_TOKEN_ENDPOINT, form);
  if (!isSuccess(response.status)) {
    const reason = failureReason(response.status, response.body);
    if (REJECTED_GRANTS.has(reason)) {
      throw new GoogleTokenRejectedError(reason);
    }
    throw new ProviderError(`Google token request failed: ${reason}`);
  }
  const parsed = GoogleTokenResponseSchema.safeParse(response.body);
  if (!parsed.success) {
    throw new ProviderError('Google token endpoint returned an invalid response', {
      cause: parsed.error,
    });
  }
  return parsed.data;
};
