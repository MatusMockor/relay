import { createServer, type Server } from 'node:net';
import {
  type Channel,
  type CoreHostInput,
  createInProcessChannelPair,
  type FromCore,
  type ToCore,
} from '@relay/mobile-core';
import { NO_DEV_TRUST, RelaySocket } from '@relay/react-native-node/sockets';
import { openDatabase } from '@relay/store-sqlite';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { bootCore } from '../boot-core';
import { connectAppSide } from '../connect-app-side';

const TRANSPORT_LOST = { code: 'internal', message: 'Spojenie s jadrom aplikácie sa prerušilo.' };
const NOT_RUNNING = { code: 'internal', message: 'Jadro aplikácie nebeží.' };
const POST_LOST = { code: 'EPIPE', message: 'A socket message to the worker could not be posted' };

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

const socketTypeOf = (message: ToCore): unknown =>
  message.type === 'socket' && typeof message.message === 'object' && message.message !== null
    ? Reflect.get(message.message, 'type')
    : undefined;

const refusingOnce = (
  channel: Channel<ToCore>,
  refuses: (message: ToCore) => boolean,
): Channel<ToCore> => {
  const refusal = { spent: false };
  return {
    post: (message) => {
      if (refusal.spent || !refuses(message)) {
        return channel.post(message);
      }
      refusal.spent = true;
      return false;
    },
    onMessage: (listener) => channel.onMessage(listener),
  };
};

const greetingServer = async (): Promise<{ server: Server; port: number }> => {
  const server = createServer((peer) => {
    peer.on('error', () => undefined);
    peer.end('* OK ready\r\n');
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  expect(port).toBeGreaterThan(0);
  return { server, port };
};

const startCore = (refuses: (message: ToCore) => boolean, logs: string[]) => {
  const pair = createInProcessChannelPair<FromCore, ToCore>();
  const connection = connectAppSide(
    refusingOnce(pair.app, refuses),
    memoryPlatform(NO_DEV_TRUST, logs),
  );
  bootCore(pair.core, memoryDatabase, 'in-process', null);
  return connection;
};

const firstOutcomeOf = (port: number): Promise<unknown> =>
  new Promise((resolve) => {
    const socket = new RelaySocket().open({ host: '127.0.0.1', port }, false);
    socket.once('error', resolve);
    socket.once('data', (chunk: Buffer) => {
      resolve(chunk.toString());
      socket.destroy();
    });
  });

describe('app side post refusals', () => {
  it('fails only the socket whose message the channel refused', async () => {
    const logs: string[] = [];
    const { server, port } = await greetingServer();
    const connection = startCore((message) => socketTypeOf(message) === 'connected', logs);
    await connection.ready;

    const refused = await firstOutcomeOf(port);
    const healthy = await firstOutcomeOf(port);
    const accounts = await connection.bridge.invoke('local.accounts.list');
    await connection.shutdown();
    server.close();

    expect(refused).toMatchObject(POST_LOST);
    expect(healthy).toBe('* OK ready\r\n');
    expect(accounts).toEqual({ ok: true, data: [] });
    expect(logs).toContain(
      'warn: [sockets] Failed to post the socket connected message for socket 1',
    );
  });

  it('halts the bridge when the channel refuses a control message', async () => {
    const logs: string[] = [];
    const connection = startCore((message) => message.type === 'power', logs);
    await connection.ready;
    const pending = connection.bridge.invoke('local.accounts.list');

    connection.postPower('suspend');

    expect(await pending).toEqual({
      ok: false,
      error: { ...TRANSPORT_LOST, delivery: 'uncertain' },
    });
    expect(await connection.bridge.invoke('local.accounts.list')).toEqual({
      ok: false,
      error: NOT_RUNNING,
    });
    expect(logs).toContain('error: Failed to post power to the core');
    await connection.shutdown();
  });
});
