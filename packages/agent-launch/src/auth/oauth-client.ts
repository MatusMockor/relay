import { z } from 'zod';
import { T3SignInError, type T3SignInFailure } from './t3-sign-in-error';

const REQUEST_TIMEOUT_MS = 15_000;

const RegisteredSchema = z.object({ client_id: z.string().min(1) });
const DecidedSchema = z.object({ redirectTo: z.url() });
const TokenSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().regex(/^bearer$/i),
  expires_in: z.number().positive(),
});
export type IssuedToken = z.infer<typeof TokenSchema>;

interface Exchange<Value> {
  path: string;
  body: string | URLSearchParams;
  schema: z.ZodType<Value>;
  step: string;
  refusal: T3SignInFailure;
}

export class OAuthClient {
  constructor(private readonly origin: string) {}

  async register(clientName: string, redirectUri: string): Promise<string> {
    const registered = await this.post({
      path: '/oauth/mcp/register',
      body: JSON.stringify({ client_name: clientName, redirect_uris: [redirectUri] }),
      schema: RegisteredSchema,
      step: 'registration',
      refusal: 'protocol',
    });
    return registered.client_id;
  }

  async decide(body: unknown): Promise<URL> {
    const decided = await this.post({
      path: '/oauth/mcp/decision',
      body: JSON.stringify(body),
      schema: DecidedSchema,
      step: 'approval',
      refusal: 'pairing-rejected',
    });
    return new URL(decided.redirectTo);
  }

  exchange(form: Record<string, string>): Promise<IssuedToken> {
    return this.post({
      path: '/oauth/mcp/token',
      body: new URLSearchParams(form),
      schema: TokenSchema,
      step: 'token exchange',
      refusal: 'protocol',
    });
  }

  async revoke(token: string): Promise<void> {
    const response = await this.send('/oauth/mcp/revoke', new URLSearchParams({ token }));
    if (!response.ok) {
      throw new T3SignInError(
        'protocol',
        `T3 Code refused the revocation with HTTP ${response.status}.`,
      );
    }
  }

  private async post<Value>(exchange: Exchange<Value>): Promise<Value> {
    const response = await this.send(exchange.path, exchange.body);
    if (response.status >= 500) {
      throw new T3SignInError('unreachable', `T3 Code answered HTTP ${response.status}.`);
    }
    if (!response.ok) {
      throw new T3SignInError(
        exchange.refusal,
        `T3 Code refused the ${exchange.step} with HTTP ${response.status}.`,
      );
    }
    const parsed = exchange.schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) {
      throw new T3SignInError('protocol', `The ${exchange.step} reply has an unexpected shape.`);
    }
    return parsed.data;
  }

  private async send(path: string, body: string | URLSearchParams): Promise<Response> {
    const headers: Record<string, string> =
      typeof body === 'string' ? { 'content-type': 'application/json' } : {};
    try {
      return await fetch(new URL(path, this.origin), {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers,
        body,
      });
    } catch (cause) {
      throw new T3SignInError('unreachable', 'T3 Code is not reachable.', { cause });
    }
  }
}
