import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { OAuthFlowError } from '@relay/local-runtime';
import { FAILURE_PAGE, SUCCESS_PAGE } from './callback-page';

const DEFAULT_CALLBACK_PATH = '/oauth/callback';
const DEFAULT_SERVICE = 'Google';
const LOOPBACK_HOST = '127.0.0.1';
const KNOWN_REFUSALS = [
  'access_denied',
  'invalid_request',
  'invalid_scope',
  'server_error',
  'temporarily_unavailable',
  'unauthorized_client',
  'unsupported_response_type',
] as const;

export interface LoopbackReceiverOptions {
  readonly expectedState: string;
  readonly timeoutMs: number;
  readonly signal?: AbortSignal;
  readonly service?: string;
  readonly callbackPath?: string;
}

export interface LoopbackReceiver {
  readonly redirectUri: string;
  readonly code: Promise<string>;
  close(): Promise<void>;
}

type Outcome = { readonly code: string } | { readonly error: OAuthFlowError };

const describeRefusal = (service: string, code: string): string => {
  const known = KNOWN_REFUSALS.find((refusal) => refusal === code);
  return known === undefined
    ? `${service} odmietol prihlásenie.`
    : `${service} odmietol prihlásenie (${known})`;
};

const readOutcome = (url: URL, expectedState: string, service: string): Outcome | null => {
  if (url.searchParams.get('state') !== expectedState) {
    return null;
  }
  const error = url.searchParams.get('error');
  if (error !== null) {
    return { error: new OAuthFlowError(describeRefusal(service, error)) };
  }
  const code = url.searchParams.get('code');
  if (code === null || code === '') {
    return { error: new OAuthFlowError('OAuth odpoveď neobsahuje autorizačný kód') };
  }
  return { code };
};

const respond = (response: ServerResponse, status: number, html: string): void => {
  response.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
  });
  response.end(html);
};

export const startLoopbackReceiver = async (
  options: LoopbackReceiverOptions,
): Promise<LoopbackReceiver> => {
  const service = options.service ?? DEFAULT_SERVICE;
  const callbackPath = options.callbackPath ?? DEFAULT_CALLBACK_PATH;
  let settle: (outcome: Outcome) => void = () => undefined;
  const code = new Promise<string>((resolve, reject) => {
    settle = (outcome) => {
      if ('code' in outcome) {
        resolve(outcome.code);
        return;
      }
      reject(outcome.error);
    };
  });
  code.catch(() => undefined);

  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    const base = `http://${LOOPBACK_HOST}`;
    if (!URL.canParse(request.url ?? '', base)) {
      respond(response, 400, FAILURE_PAGE);
      return;
    }
    const url = new URL(request.url ?? '', base);
    if (request.method !== 'GET' || url.pathname !== callbackPath) {
      respond(response, 404, FAILURE_PAGE);
      return;
    }
    const outcome = readOutcome(url, options.expectedState, service);
    if (outcome === null) {
      respond(response, 400, FAILURE_PAGE);
      return;
    }
    respond(
      response,
      'code' in outcome ? 200 : 400,
      'code' in outcome ? SUCCESS_PAGE : FAILURE_PAGE,
    );
    settle(outcome);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, LOOPBACK_HOST, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const timeout = setTimeout(() => {
    settle({ error: new OAuthFlowError(`Prihlásenie cez ${service} vypršalo`) });
  }, options.timeoutMs);
  const onAbort = () => {
    settle({ error: new OAuthFlowError(`Prihlásenie cez ${service} bolo zrušené`) });
  };
  options.signal?.addEventListener('abort', onAbort, { once: true });
  if (options.signal?.aborted === true) {
    onAbort();
  }
  const close = () =>
    new Promise<void>((resolve) => {
      clearTimeout(timeout);
      options.signal?.removeEventListener('abort', onAbort);
      server.closeAllConnections();
      server.close(() => {
        resolve();
      });
    });

  const { port } = server.address() as AddressInfo;
  return {
    redirectUri: `http://${LOOPBACK_HOST}:${String(port)}${callbackPath}`,
    code,
    close,
  };
};
