import { ProviderError, ValidationError } from '@relay/engine';
import type { SlackNetworkPolicy } from '../network-policy';
import { delay } from './delay';
import type { PaceLimit } from './lane-pace';
import type { SlackPriority } from './method-lane';
import { laneOwnerOf } from './lane-owner';
import { MethodLanes } from './method-lanes';
import {
  isRateLimitCode,
  isServerFailure,
  rateLimited,
  SLACK_INVALID_MESSAGE,
  SLACK_UNREACHABLE_MESSAGE,
  slackApiError,
  SlackNotSentError,
  SlackUnavailableError,
  slackUnreachable,
  uncertainDelivery,
} from './slack-api-errors';
import {
  isSlackMethod,
  SLACK_METHODS,
  type SlackMethod,
  type SlackMethodSpec,
  type SlackResult,
  type SlackSendPace,
} from './slack-methods';
import { type SlackEnvelope, SlackEnvelopeSchema } from './slack-schemas';
import { neverSent } from './transport-errors';

export type SlackParams = Readonly<Record<string, string | number | boolean | null | undefined>>;

export interface SlackTokens {
  readonly userToken: string;
  readonly appToken: string;
}

export interface SlackCallOptions {
  readonly priority?: SlackPriority;
  readonly signal?: AbortSignal | undefined;
  readonly waitsForLimit?: boolean;
}

export interface SlackReply<Data> {
  readonly data: Data;
  readonly scopes: readonly string[];
}

export interface SlackWebClientOptions {
  readonly timeoutMs?: number;
  readonly retryDelaysMs?: readonly number[];
  readonly backgroundIntervalMs?: number;
  readonly sendPace?: SlackSendPace;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_RETRY_DELAYS_MS = [500, 2000];
const DEFAULT_RETRY_AFTER_SECONDS = 30;
const MAX_RETRY_AFTER_SECONDS = 3600;
const RATE_LIMIT_RETRIES = 3;

const formOf = (params: SlackParams): URLSearchParams => {
  const form = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined) {
      form.set(key, String(value));
    }
  }
  return form;
};

const retryAfterMs = (response: Response): number => {
  const raw = response.headers.get('retry-after') ?? '';
  const seconds = /^\d{1,6}$/.test(raw) ? Number(raw) : DEFAULT_RETRY_AFTER_SECONDS;
  return Math.min(seconds, MAX_RETRY_AFTER_SECONDS) * 1000;
};

const scopesOf = (response: Response): readonly string[] =>
  (response.headers.get('x-oauth-scopes') ?? '')
    .split(',')
    .map((scope) => scope.trim())
    .filter((scope) => scope !== '');

export class SlackWebClient {
  private readonly lanes = new MethodLanes();
  private lifetime = new AbortController();

  constructor(
    private readonly network: SlackNetworkPolicy,
    private readonly options: SlackWebClientOptions = {},
  ) {}

  get signal(): AbortSignal {
    return this.lifetime.signal;
  }

  halt(): void {
    this.lifetime.abort();
  }

  resume(): void {
    if (!this.lifetime.signal.aborted) {
      return;
    }
    this.lifetime = new AbortController();
  }

  async call<Method extends SlackMethod>(
    tokens: SlackTokens,
    method: Method,
    params: SlackParams = {},
    options: SlackCallOptions = {},
  ): Promise<SlackResult<Method>> {
    const reply = await this.callWithScopes(tokens, method, params, options);
    return reply.data;
  }

  async callWithScopes<Method extends SlackMethod>(
    tokens: SlackTokens,
    method: Method,
    params: SlackParams = {},
    options: SlackCallOptions = {},
  ): Promise<SlackReply<SlackResult<Method>>> {
    if (!isSlackMethod(method)) {
      throw new ValidationError('Táto metóda Slacku nie je povolená.');
    }
    const spec: SlackMethodSpec = SLACK_METHODS[method];
    const token = spec.token === 'app' ? tokens.appToken : tokens.userToken;
    const signal = this.signalOf(options);
    const reply = await this.lanes.submit(laneOwnerOf(token), method, {
      priority: options.priority ?? 'user',
      rateLimitRetries: this.rateLimitRetries(spec, options),
      backgroundIntervalMs: this.options.backgroundIntervalMs ?? spec.backgroundIntervalMs,
      limits: this.limitsOf(spec, params),
      signal,
      run: () => this.attempt(method, spec, token, params, signal),
    });
    return reply as SlackReply<SlackResult<Method>>;
  }

  private signalOf({ signal }: SlackCallOptions): AbortSignal {
    const { signal: lifetime } = this.lifetime;
    return signal === undefined ? lifetime : AbortSignal.any([lifetime, signal]);
  }

  private rateLimitRetries(
    { recovery }: SlackMethodSpec,
    { waitsForLimit = true }: SlackCallOptions,
  ): number {
    return recovery === 'uncertain' || !waitsForLimit ? 0 : RATE_LIMIT_RETRIES;
  }

  private limitsOf(spec: SlackMethodSpec, { channel }: SlackParams): readonly PaceLimit[] {
    if (spec.pace === null) {
      return [];
    }
    const { channelIntervalMs, workspaceIntervalMs } = this.options.sendPace ?? spec.pace;
    return [
      { key: 'workspace', intervalMs: workspaceIntervalMs },
      { key: `channel ${String(channel)}`, intervalMs: channelIntervalMs },
    ];
  }

  private async attempt(
    method: SlackMethod,
    spec: SlackMethodSpec,
    token: string,
    params: SlackParams,
    signal: AbortSignal,
  ): Promise<SlackReply<unknown>> {
    const delays =
      spec.recovery === 'retry' ? (this.options.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS) : [];
    for (const waitMs of delays) {
      try {
        return await this.request(method, spec, token, params, signal);
      } catch (error) {
        if (!(error instanceof SlackUnavailableError) || signal.aborted) {
          throw error;
        }
        await delay(waitMs, signal);
        signal.throwIfAborted();
      }
    }
    return await this.request(method, spec, token, params, signal);
  }

  private async request(
    method: SlackMethod,
    spec: SlackMethodSpec,
    token: string,
    params: SlackParams,
    signal: AbortSignal,
  ): Promise<SlackReply<unknown>> {
    const lost = () => (spec.recovery === 'uncertain' ? uncertainDelivery() : slackUnreachable());
    const response = await this.post(method, token, params, signal).catch((error: unknown) => {
      throw neverSent(error) && spec.recovery === 'uncertain'
        ? new SlackNotSentError(SLACK_UNREACHABLE_MESSAGE)
        : lost();
    });
    if (response.status === 429) {
      await response.body?.cancel();
      throw rateLimited(retryAfterMs(response));
    }
    if (response.status >= 500) {
      await response.body?.cancel();
      throw lost();
    }
    const payload: unknown = await response.json().catch(() => {
      throw lost();
    });
    const envelope = SlackEnvelopeSchema.safeParse(payload);
    if (!envelope.success) {
      throw spec.recovery === 'uncertain' ? lost() : new ProviderError(SLACK_INVALID_MESSAGE);
    }
    if (!envelope.data.ok) {
      throw this.rejection(envelope.data, response, lost);
    }
    const data = spec.schema.safeParse(payload);
    if (!data.success) {
      throw spec.recovery === 'uncertain'
        ? lost()
        : new ProviderError(SLACK_INVALID_MESSAGE, { cause: data.error });
    }
    return { data: data.data, scopes: scopesOf(response) };
  }

  private rejection(
    { error, needed }: SlackEnvelope,
    response: Response,
    lost: () => Error,
  ): Error {
    const code = error ?? 'unknown_error';
    if (isRateLimitCode(code)) {
      return rateLimited(retryAfterMs(response));
    }
    if (isServerFailure(code)) {
      return lost();
    }
    return slackApiError(code, needed ?? '');
  }

  private post(
    method: SlackMethod,
    token: string,
    params: SlackParams,
    signal: AbortSignal,
  ): Promise<Response> {
    const timeout = AbortSignal.timeout(this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    return fetch(`${this.network.apiUrl}/${method}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      body: formOf(params),
      redirect: 'error',
      signal: AbortSignal.any([timeout, signal]),
    });
  }
}
