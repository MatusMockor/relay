const LOOPBACK_HOSTS = new Set(['127.0.0.1', '[::1]', 'localhost']);

export const isLoopbackUrl = (value: string): boolean =>
  LOOPBACK_HOSTS.has(new URL(value).hostname);

export const parseMcpUrl = (value: string): URL => {
  const url = new URL(value);
  url.hash = '';
  if (url.protocol === 'https:') {
    return url;
  }
  if (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname)) {
    return url;
  }
  throw new Error('The T3 MCP address must use https or a loopback host.');
};
