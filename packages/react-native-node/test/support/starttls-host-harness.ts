import { type DevRoutes, NO_DEV_ROUTES } from '../../src/sockets/dev-routes';
import { type DevTrust, NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import { SocketHost } from '../../src/sockets/socket-host';
import type { SocketToWorker } from '../../src/sockets/socket-protocol';
import { scriptedRawSocket } from './scripted-raw-socket';

export interface StartTlsHostTarget {
  readonly host?: string;
  readonly port?: number;
  readonly tls?: boolean;
  readonly trust?: DevTrust;
  readonly routes?: DevRoutes;
}

const base64 = (text: string): string => Buffer.from(text, 'utf8').toString('base64');

export const textOf = (messages: readonly SocketToWorker[]): string =>
  messages
    .map((message) =>
      message.type === 'data' ? Buffer.from(message.data, 'base64').toString('utf8') : '',
    )
    .join('');

export const after = (methods: string[], marker: string): string[] =>
  methods.slice(methods.lastIndexOf(marker));

export const startTlsHost = ({
  host = '127.0.0.1',
  port = 3143,
  tls = false,
  trust = NO_DEV_TRUST,
  routes = NO_DEV_ROUTES,
}: StartTlsHostTarget = {}) => {
  const raw = scriptedRawSocket();
  const posted: SocketToWorker[] = [];
  const socketHost = new SocketHost(
    raw,
    (message) => posted.push(message) > 0,
    trust,
    undefined,
    routes,
  );
  socketHost.receive({ type: 'connect', id: 1, host, port, tls });
  raw.connectNow();
  const writeBase64 = (data: string, whole = true): void => {
    socketHost.receive({ type: 'write', id: 1, data, whole });
  };
  const write = (text: string): void => {
    writeBase64(base64(text));
  };
  const send = (type: 'upgrade' | 'pause' | 'resume'): void => {
    socketHost.receive(type === 'upgrade' ? { type, id: 1, servername: host } : { type, id: 1 });
  };
  const types = (): string[] => posted.map((message) => message.type);
  const writes = (): string[] =>
    raw.calls.flatMap((call) => (call.method === 'write' ? [call.text] : []));
  return { raw, posted, write, writeBase64, send, types, writes };
};
