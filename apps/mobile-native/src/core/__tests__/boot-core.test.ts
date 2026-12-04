import type { CoreHostInput } from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { openDatabase } from '@relay/store-sqlite';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { runInProcessCore } from '../run-in-process-core';

const BOOT_PREFIX = 'info: relay-core boot ';

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

describe('bootCore', () => {
  it('reports the runtime, the IDNA implementation and NFKC support at boot', async () => {
    const logs: string[] = [];
    const connection = runInProcessCore(memoryPlatform(NO_DEV_TRUST, logs), memoryDatabase);
    await connection.ready;
    await connection.shutdown();

    const boot = logs.find((line) => line.startsWith(BOOT_PREFIX));
    expect(JSON.parse(boot?.slice(BOOT_PREFIX.length) ?? '{}')).toEqual({
      runtime: 'in-process',
      hermes: false,
      idna: 'url',
      nfkc: true,
    });
  });
});
