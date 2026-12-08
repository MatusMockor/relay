import { ProviderError } from '@relay/engine';
import { GOOGLE_TOKEN_ENDPOINT, type GoogleOAuthClientConfig } from './google-oauth-config';
import {
  GoogleTokenErrorSchema,
  GoogleTokenResponseSchema,
  type GoogleTokenResponse,
} from './google-token-response';
import { fetchTokenTransport, type TokenTransport } from './token-transport';

const REJECTED_GRANTS = new Set(['invalid_grant', 'unauthorized_client', 'invalid_client']);

export class GoogleTokenRejectedError extends ProviderError {
  constructor(readonly reason: string) {
    super(`Google token request failed: ${reason}`);
  }
}

const isSuccess = (status: number): boolean => status >= 200 && status < 300;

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
    const parsedError = GoogleTokenErrorSchema.safeParse(response.body);
    const reason = parsedError.success ? parsedError.data.error : `HTTP ${String(response.status)}`;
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
