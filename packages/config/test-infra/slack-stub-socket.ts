import type { AddressInfo } from 'node:net';
import { type RawData, type WebSocket, WebSocketServer } from 'ws';
import type { SlackStubRecord } from './slack-stub-types';
import { parseJsonOrNull } from './stub-http';

export interface SlackStubSocket {
  readonly port: number;
  readonly acknowledged: string[];
  readonly connectionCount: number;
  readonly acceptedCount: number;
  sendsHello: boolean;
  issueUrl(): string;
  sendEvent(event: SlackStubRecord, eventId?: string, wrapper?: SlackStubRecord): string;
  sendRaw(frame: unknown): void;
  disconnect(reason: string): void;
  dropConnections(): void;
  freeze(): void;
  close(): Promise<void>;
}

const textOf = (data: RawData): string =>
  Buffer.isBuffer(data) ? data.toString('utf8') : Buffer.from(data as ArrayBuffer).toString('utf8');

export const startSlackStubSocket = async (
  ownerId: string,
  workspaceId: string,
): Promise<SlackStubSocket> => {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  const acknowledged: string[] = [];
  const tickets = new Set<string>();
  const connections: WebSocket[] = [];
  const state = { sendsHello: true, accepted: 0, issued: 0, envelopes: 0 };

  server.on('connection', (socket, request) => {
    const ticket = new URL(request.url ?? '/', 'ws://stub').searchParams.get('ticket') ?? '';
    if (!tickets.delete(ticket)) {
      socket.close(4001);
      return;
    }
    connections.push(socket);
    state.accepted += 1;
    socket.on('close', () => {
      connections.splice(connections.indexOf(socket), 1);
    });
    socket.on('message', (data) => {
      const body = parseJsonOrNull(textOf(data)) as { envelope_id?: unknown } | null;
      if (typeof body?.envelope_id === 'string') {
        acknowledged.push(body.envelope_id);
      }
    });
    if (state.sendsHello) {
      socket.send(JSON.stringify({ type: 'hello', num_connections: connections.length }));
    }
  });

  const sendRaw = (frame: unknown): void => {
    connections.at(-1)?.send(typeof frame === 'string' ? frame : JSON.stringify(frame));
  };

  return {
    port,
    acknowledged,
    get connectionCount() {
      return connections.length;
    },
    get acceptedCount() {
      return state.accepted;
    },
    get sendsHello() {
      return state.sendsHello;
    },
    set sendsHello(value: boolean) {
      state.sendsHello = value;
    },
    issueUrl: () => {
      state.issued += 1;
      const ticket = `ticket-${String(state.issued)}`;
      tickets.add(ticket);
      return `ws://127.0.0.1:${String(port)}/link?ticket=${ticket}`;
    },
    sendEvent: (event, eventId, wrapper = {}) => {
      state.envelopes += 1;
      const envelopeId = `envelope-${String(state.envelopes)}`;
      sendRaw({
        envelope_id: envelopeId,
        type: 'events_api',
        accepts_response_payload: false,
        payload: {
          type: 'event_callback',
          event_id: eventId ?? `Ev${String(state.envelopes)}`,
          team_id: workspaceId,
          authorizations: [{ team_id: workspaceId, user_id: ownerId, is_bot: false }],
          event,
          ...wrapper,
        },
      });
      return envelopeId;
    },
    sendRaw,
    disconnect: (reason) => {
      sendRaw({ type: 'disconnect', reason });
    },
    dropConnections: () => {
      for (const socket of [...connections]) {
        socket.terminate();
      }
    },
    freeze: () => {
      for (const socket of connections) {
        socket.pause();
      }
    },
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of server.clients) {
          socket.terminate();
        }
        server.close(() => {
          resolve();
        });
      }),
  };
};
