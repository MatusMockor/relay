import { AllowlistTransport } from '../http/allowlist-transport';
import type { HttpTransport } from '../http/http-transport';

const escapePath = (path: string): string => path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const createT3ReadTransport = (inner: HttpTransport, mcpUrl: string): HttpTransport => {
  const { origin, pathname } = new URL(mcpUrl);
  return new AllowlistTransport(inner, origin, [
    { method: 'POST', path: new RegExp(`^${escapePath(pathname)}$`) },
  ]);
};

export const createT3AuthTransport = (inner: HttpTransport, mcpUrl: string): HttpTransport =>
  new AllowlistTransport(inner, new URL(mcpUrl).origin, [
    { method: 'POST', path: /^\/oauth\/mcp\/(register|decision|token|revoke)$/ },
  ]);
