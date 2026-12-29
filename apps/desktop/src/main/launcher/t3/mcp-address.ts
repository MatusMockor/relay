const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export const toMcpUrl = (serverUrl: string): string => {
  const url = new URL(serverUrl);
  if (url.pathname === '/') {
    url.pathname = '/mcp';
  }
  return url.href;
};

export const machineLabelOf = (mcpUrl: string): string => {
  const { hostname } = new URL(mcpUrl);
  return LOOPBACK_HOSTS.has(hostname) ? 'Tento počítač' : `Server ${hostname}`;
};
