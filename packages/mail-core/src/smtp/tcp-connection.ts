import { connect, type Socket } from 'node:net';

const ADDRESS_ATTEMPT_TIMEOUT_MS = 3_000;

export interface TcpConnectionRequest {
  readonly host: string;
  readonly port: number;
  readonly timeoutMs: number;
  readonly signal: AbortSignal;
}

export interface TcpConnectionObserver {
  readonly connected: (socket: Socket) => void;
  readonly failed: (error: Error) => void;
}

export type TcpOpener = (request: TcpConnectionRequest, observer: TcpConnectionObserver) => void;

const closedError = (): Error => new Error('SMTP transport is closed');

const toConnectError = (error: Error): Error => {
  if (!(error instanceof AggregateError)) {
    return error;
  }
  const reasons = error.errors.map((reason) =>
    reason instanceof Error ? reason.message : String(reason),
  );
  return new Error(reasons.join('; '), { cause: error });
};

export const openTcpConnection: TcpOpener = ({ host, port, timeoutMs, signal }, observer) => {
  if (signal.aborted) {
    observer.failed(closedError());
    return;
  }
  const socket = connect({
    host,
    port,
    keepAlive: true,
    autoSelectFamily: true,
    autoSelectFamilyAttemptTimeout: ADDRESS_ATTEMPT_TIMEOUT_MS,
  });
  const abort = (): void => {
    socket.destroy(closedError());
  };
  const timer = setTimeout(() => {
    socket.destroy(new Error('Connection timeout'));
  }, timeoutMs);
  const release = (): void => {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
    socket.off('connect', onConnect);
    socket.off('error', onError);
  };
  const onConnect = (): void => {
    release();
    observer.connected(socket);
  };
  const onError = (error: Error): void => {
    release();
    observer.failed(toConnectError(error));
  };
  signal.addEventListener('abort', abort, { once: true });
  socket.once('connect', onConnect);
  socket.once('error', onError);
};
