import {
  type Channel,
  type CoreHostInput,
  createInProcessChannelPair,
  type FromCore,
  type ToCore,
} from '@relay/mobile-core';
import { NO_DEV_TRUST, RelaySocket } from '@relay/react-native-node/sockets';
import { openDatabase } from '@relay/store-sqlite';
import { AttachmentIdSchema } from '@relay/shared';
import { cachedFiles } from '../../../test/support/cached-files';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { bootCore } from '../boot-core';
import { connectAppSide } from '../connect-app-side';
import { runInProcessCore } from '../run-in-process-core';

const BOOT_PREFIX = 'info: relay-core boot ';

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

const isSocketWrite = (message: FromCore): boolean =>
  message.type === 'socket' &&
  typeof message.message === 'object' &&
  message.message !== null &&
  Reflect.get(message.message, 'type') === 'write';

const refusingSocketWrites = (channel: Channel<FromCore>): Channel<FromCore> => ({
  post: (message) => {
    if (isSocketWrite(message)) {
      throw new Error('The worklet channel is closed');
    }
    channel.post(message);
  },
  onMessage: (listener) => channel.onMessage(listener),
});

describe('bootCore', () => {
  it('reports the runtime, the IDNA implementation and NFKC support at boot', async () => {
    const logs: string[] = [];
    const connection = runInProcessCore(memoryPlatform(NO_DEV_TRUST, logs), memoryDatabase);
    await connection.ready;
    await connection.shutdown();

    const boot = logs.find((line) => line.startsWith(BOOT_PREFIX));
    expect(JSON.parse(boot?.slice(BOOT_PREFIX.length) ?? '{}')).toEqual({
      runtime: 'in-process',
      attachmentFiles: false,
      hermes: false,
      idna: 'url',
      nfkc: true,
    });
  });

  it('passes the attachment files to the core host', async () => {
    const cache = cachedFiles();
    const logs: string[] = [];
    const connection = runInProcessCore(
      memoryPlatform(NO_DEV_TRUST, logs),
      memoryDatabase,
      cache.files,
    );
    await connection.ready;

    const result = await connection.request({
      kind: 'attachment.file',
      attachmentId: AttachmentIdSchema.parse('att_unknown'),
      maxBytes: 1_000,
      folder: 'open-boot-1',
    });
    await connection.shutdown();
    cache.remove();

    expect(result).toMatchObject({ ok: false, error: { code: 'not_found' } });
    expect(logs.find((line) => line.startsWith(BOOT_PREFIX))).toContain('"attachmentFiles":true');
  });

  it('fails a socket write whose post to the app side failed', async () => {
    const logs: string[] = [];
    const pair = createInProcessChannelPair<FromCore, ToCore>();
    const connection = connectAppSide(pair.app, memoryPlatform(NO_DEV_TRUST, logs));
    bootCore(refusingSocketWrites(pair.core), memoryDatabase, 'in-process', null);
    await connection.ready;
    const socket = new RelaySocket().open({ host: '127.0.0.1', port: 1 }, false);
    const errors: unknown[] = [];
    socket.on('error', (error) => errors.push(error));

    const outcome = await new Promise<unknown>((resolve) => {
      socket.write('A1 NOOP\r\n', (error) => {
        resolve(error ?? 'written');
      });
    });
    await connection.shutdown();

    expect(outcome).toMatchObject({ code: 'EPIPE' });
    expect(errors).toMatchObject([{ code: 'EPIPE' }]);
    expect(logs).toContain('warn: [sockets] Failed to post the socket write message for socket 1');
  });
});
