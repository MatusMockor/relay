import { DefaultRestOptions, REST, type RESTOptions } from '@discordjs/rest';
import type { RoutePolicy } from './route-policy';

export const DISCORD_API_URL: string = DefaultRestOptions.api;

const API_VERSION = '10';
const DOT_SEGMENT = /(^|\/)(\.|%2e){1,2}(\/|$)/i;

export class BlockedDiscordRequestError extends Error {
  override readonly name = 'BlockedDiscordRequestError';

  constructor(method: string) {
    super(`Blocked a ${method} request outside the Discord allowlist`);
  }
}

export interface GuardedRestOptions {
  token: string;
  policy: RoutePolicy;
  apiUrl: string;
}

const relativePath = (url: string, root: string): string | null => {
  if (!url.startsWith(`${root}/`)) {
    return null;
  }
  const path = url.slice(root.length);
  if (DOT_SEGMENT.test(path)) {
    return null;
  }
  return path;
};

const guardRequests = ({ policy, apiUrl }: GuardedRestOptions): RESTOptions['makeRequest'] => {
  const root = `${apiUrl}/v${API_VERSION}`;
  return async (url, init) => {
    const method = init.method ?? 'GET';
    const path = relativePath(url, root);
    if (path === null || !policy({ method, path, body: init.body })) {
      throw new BlockedDiscordRequestError(method);
    }
    return DefaultRestOptions.makeRequest(url, init);
  };
};

export const createGuardedRest = (options: GuardedRestOptions): REST =>
  new REST({
    version: API_VERSION,
    api: options.apiUrl,
    makeRequest: guardRequests(options),
  }).setToken(options.token);

export const withGuardedRest = async <Value>(
  options: GuardedRestOptions,
  use: (rest: REST) => Promise<Value>,
): Promise<Value> => {
  const rest = createGuardedRest(options);
  try {
    return await use(rest);
  } finally {
    rest.clearHashSweeper();
    rest.clearHandlerSweeper();
  }
};
