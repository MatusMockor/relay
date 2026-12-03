import {
  describeIssues,
  type SocketLog,
  type SocketToHost,
  type SocketToWorker,
  SocketToWorkerSchema,
} from './socket-protocol';

export type SocketListener = (message: SocketToWorker) => void;

export interface SocketLink {
  post(message: SocketToHost): void;
  receive(message: unknown): void;
  open(listener: SocketListener): number;
  listen(id: number, listener: SocketListener): void;
  forget(id: number): void;
}

const consoleLog: SocketLog = (level, line) => {
  console.warn(`[sockets:${level}] ${line}`);
};

export const createSocketLink = (
  post: (message: SocketToHost) => void,
  log: SocketLog = consoleLog,
): SocketLink => {
  const listeners = new Map<number, SocketListener>();
  let lastId = 0;
  return {
    post,
    receive: (message) => {
      const parsed = SocketToWorkerSchema.safeParse(message);
      if (!parsed.success) {
        log('warn', `Dropped malformed socket message: ${describeIssues(parsed.error)}`);
        return;
      }
      try {
        listeners.get(parsed.data.id)?.(parsed.data);
      } catch (error) {
        log('error', `Socket listener failed: ${String(error)}`);
      }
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
  };
};

let installed: SocketLink | undefined;

export const installSocketLink = (link: SocketLink): void => {
  installed = link;
};

export const installedSocketLink = (): SocketLink | undefined => installed;
