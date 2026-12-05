import type { CoreHostInput } from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { AttachmentIdSchema } from '@relay/shared';
import { openDatabase } from '@relay/store-sqlite';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { runTappedInProcessCore } from '../../../test/support/tapped-in-process-core';
import { mobileMailClient } from '../mobile-mail-client';

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

const startClient = async () => {
  const core = runTappedInProcessCore(memoryPlatform(NO_DEV_TRUST), memoryDatabase);
  await core.connection.ready;
  const client = mobileMailClient(core.connection.bridge);
  return {
    core,
    client,
    stop: async () => {
      client.dispose();
      await core.connection.shutdown();
    },
  };
};

describe('mobileMailClient', () => {
  it('refuses to download an attachment without asking the core', async () => {
    const { core, client, stop } = await startClient();

    await expect(
      client.downloadAttachment(AttachmentIdSchema.parse('att_any')),
    ).rejects.toMatchObject({ code: 'not_implemented' });

    expect(core.fromCore.filter((message) => message.type === 'invoke.result')).toEqual([]);
    await stop();
  });

  it('keeps every other call on the core', async () => {
    const { client, stop } = await startClient();

    await expect(client.listAccounts()).resolves.toEqual([]);
    await stop();
  });
});
