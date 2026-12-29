import { AllowlistTransport } from '../http/allowlist-transport';
import type { HttpTransport } from '../http/http-transport';

const escapePath = (path: string): string => path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const createT3Transport = (inner: HttpTransport, mcpUrl: string): HttpTransport => {
  const { origin, pathname } = new URL(mcpUrl);
  return new AllowlistTransport(inner, origin, [
    { method: 'POST', path: new RegExp(`^${escapePath(pathname)}$`) },
    { method: 'POST', path: /^\/oauth\/mcp\/(register|decision|token|revoke)$/ },
  ]);
};
