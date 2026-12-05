import { MailClientError } from '@relay/client';
import type { MailPageRequest } from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { MessageIdSchema } from '@relay/shared';
import { openDatabase } from '@relay/store-sqlite';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { runInProcessCore } from '../../core/run-in-process-core';
import { NATIVE_MAIL_PALETTE } from '../../theme/mail-palette';
import { coreMailPages } from '../core-mail-pages';

const request: MailPageRequest = {
  kind: 'mail.page',
  messageId: MessageIdSchema.parse('missing-message'),
  allowRemote: false,
  palette: NATIVE_MAIL_PALETTE,
  inlineParts: [],
};

const startCore = () =>
  runInProcessCore(memoryPlatform(NO_DEV_TRUST), () =>
    openDatabase(':memory:', { transactionScope: 'explicit' }),
  );

describe('coreMailPages', () => {
  it('returns the page result the core built', async () => {
    const connection = startCore();
    await connection.ready;

    await expect(coreMailPages(connection).page(request)).resolves.toEqual({
      status: 'failed',
      textBody: null,
    });
    await connection.shutdown();
  });

  it('turns a refused request into a client error', async () => {
    const connection = startCore();
    await connection.ready;
    await connection.shutdown();

    const failure = coreMailPages(connection).page(request);

    await expect(failure).rejects.toBeInstanceOf(MailClientError);
    await expect(failure).rejects.toThrow('Jadro aplikácie nebeží.');
  });
});
