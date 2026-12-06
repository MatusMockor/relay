import { NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import * as netShim from '../../src/sockets/net-shim';
import type { RelaySocket } from '../../src/sockets/relay-socket';
import { SocketHost } from '../../src/sockets/socket-host';
import { createSocketLink, installSocketLink } from '../../src/sockets/socket-link';
import type { SocketToHost, SocketToWorker } from '../../src/sockets/socket-protocol';
import { recordingRawSocketFactory } from './recording-raw-socket-factory';
import { scriptedRawSocket } from './scripted-raw-socket';

export type WorkerDelivery = (message: SocketToWorker) => boolean;

const deliverAll: WorkerDelivery = () => true;

export const relayOverScriptedSocket = (delivers: WorkerDelivery = deliverAll) => {
  const scripted = scriptedRawSocket();
  const factory = recordingRawSocketFactory(scripted);
  const sent: SocketToHost[] = [];
  const link = createSocketLink((message) => {
    sent.push(message);
    host.receive(message);
    return true;
  });
  const host = new SocketHost(
    factory,
    (message) => {
      if (!delivers(message)) {
        return false;
      }
      link.receive(message);
      return true;
    },
    NO_DEV_TRUST,
  );
  installSocketLink(link);
  const socket = netShim.connect(3143, '127.0.0.1');
  scripted.connectNow();
  const postedBytes = (): number =>
    sent.reduce(
      (total, message) =>
        message.type === 'write' ? total + Buffer.from(message.data, 'base64').byteLength : total,
      0,
    );
  return { scripted, factory, socket, sent, postedBytes };
};

export const settled = async (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

export const writeOutcomes = (
  socket: RelaySocket,
  chunk: Uint8Array,
  outcomes: unknown[],
): void => {
  socket.write(chunk, (error) => outcomes.push(error ?? 'written'));
};

export const closeOf = async (socket: RelaySocket): Promise<void> =>
  new Promise((resolve) => {
    socket.once('close', resolve);
  });
