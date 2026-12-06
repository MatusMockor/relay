import {
  describeIssues,
  type SocketLog,
  type SocketToHost,
  type SocketToWorker,
  SocketToWorkerSchema,
} from './socket-protocol';

export type SocketListener = (message: SocketToWorker) => void;

export interface SocketLink {
  post(message: SocketToHost): boolean;
  receive(message: unknown): void;
  open(listener: SocketListener): number;
  listen(id: number, listener: SocketListener): void;
  forget(id: number): void;
  closeAll(): void;
}

const LINK_CLOSED = 'The socket link was closed';
const POST_FAILED = 'The socket message could not be posted';

const consoleLog: SocketLog = (level, line) => {
  console.warn(`[sockets:${level}] ${line}`);
};

const postedSafely = (post: (message: SocketToHost) => boolean, message: SocketToHost): boolean => {
  try {
    return post(message);
  } catch {
    return false;
  }
};

export const createSocketLink = (
  post: (message: SocketToHost) => boolean,
  log: SocketLog = consoleLog,
): SocketLink => {
  const listeners = new Map<number, SocketListener>();
  let lastId = 0;
  const notify = (id: number, message: SocketToWorker): void => {
    try {
      listeners.get(id)?.(message);
    } catch (error) {
      log('error', `Socket listener failed: ${String(error)}`);
    }
  };
  return {
    post: (message) => {
      if (postedSafely(post, message)) {
        return true;
      }
      log(
        'warn',
        `Failed to post the socket ${message.type} message for socket ${String(message.id)}`,
      );
      notify(message.id, { type: 'error', id: message.id, code: 'EPIPE', message: POST_FAILED });
      return false;
    },
    receive: (message) => {
      const parsed = SocketToWorkerSchema.safeParse(message);
      if (!parsed.success) {
        log('warn', `Dropped malformed socket message: ${describeIssues(parsed.error)}`);
        return;
      }
      notify(parsed.data.id, parsed.data);
    },
    open: (listener) => {
      lastId += 1;
      listeners.set(lastId, listener);
      return lastId;
    },
    listen: (id, listener) => {
      listeners.set(id, listener);
    },
    forget: (id) => {
      listeners.delete(id);
    },
    closeAll: () => {
      const open = [...listeners.entries()];
      listeners.clear();
      open.forEach(([id, listener]) => {
        try {
          listener({ type: 'error', id, code: 'ECONNRESET', message: LINK_CLOSED });
        } catch (error) {
          log('error', `Socket listener failed: ${String(error)}`);
        }
      });
    },
  };
};

let installed: SocketLink | undefined;

export const installSocketLink = (link: SocketLink): void => {
  installed = link;
};

export const installedSocketLink = (): SocketLink | undefined => installed;
