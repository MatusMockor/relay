import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import {
  createInProcessChannelPair,
  type CoreHostInput,
  type FromCore,
  type ToCore,
} from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { openDatabase } from '@relay/store-sqlite';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { auditAccessibility } from '../../../test/support/accessibility-audit';
import { NO_ROOT, sequentialNonces } from '../../../test/support/attachment-opening';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { recordingShare } from '../../../test/support/recording-share';
import { RecordingUrlOpener } from '../../../test/support/recording-url-opener';
import { testServices } from '../../../test/support/render-app';
import { connectAppSide } from '../../core/connect-app-side';
import type { MobilePlatform } from '../../core/mobile-platform';
import { runInProcessCore } from '../../core/run-in-process-core';
import { createAttachmentOpener } from '../../platform/attachment-opener';
import { BootGate } from '../BootGate';
import { coreMailPages } from '../core-mail-pages';
import type { MobileSession } from '../mobile-session';
import { SessionOwner } from '../session-owner';

const testPlatform = (logs: string[]): MobilePlatform => memoryPlatform(NO_DEV_TRUST, logs);

const missingDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(join(tmpdir(), 'relay-missing-directory', 'relay.sqlite'), {
    transactionScope: 'explicit',
    readonly: true,
  });

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

const sessionOf = (connection: MobileSession['connection']): MobileSession => {
  const client = createLocalMailClient(connection.bridge);
  return {
    client,
    services: {
      ...testServices(client),
      pages: coreMailPages(connection),
      urls: new RecordingUrlOpener(),
      attachments: createAttachmentOpener({
        request: connection.request,
        share: recordingShare().share,
        root: NO_ROOT,
        nonce: sequentialNonces(),
      }),
    },
    connection,
  };
};

describe('BootGate', () => {
  it('BootGate shows the boot error and retries', async () => {
    const logs: string[] = [];
    const sessions: MobileSession[] = [];
    const openers = [missingDatabase, memoryDatabase];
    const compose = (): MobileSession => {
      const connection = runInProcessCore(
        testPlatform(logs),
        openers[sessions.length] ?? memoryDatabase,
      );
      const session = sessionOf(connection);
      sessions.push(session);
      return session;
    };
    const rendered: MailClient[] = [];
    const owner = new SessionOwner(compose);

    await render(
      <BootGate owner={owner}>
        {({ client }) => {
          rendered.push(client);
          return <Text>Schránka</Text>;
        }}
      </BootGate>,
    );

    expect(await screen.findByText('Aplikáciu sa nepodarilo spustiť')).toBeTruthy();
    expect(screen.queryByText('Schránka')).toBeNull();
    expect(auditAccessibility(screen.container)).toEqual([]);

    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));

    expect(await screen.findByText('Schránka')).toBeTruthy();
    expect(sessions).toHaveLength(2);
    expect(rendered.at(-1)).toBe(sessions[1]?.client);
    await owner.release();
    await Promise.all(sessions.map((session) => session.connection.shutdown()));
  });

  it('shows the boot error when the core never reports ready', async () => {
    const sessions: MobileSession[] = [];
    const compose = (): MobileSession => {
      const silentCore = createInProcessChannelPair<FromCore, ToCore>();
      const connection = connectAppSide(silentCore.app, testPlatform([]));
      const session = sessionOf(connection);
      sessions.push(session);
      return session;
    };

    const owner = new SessionOwner(compose);

    await render(
      <BootGate owner={owner} bootTimeoutMs={10}>
        {() => <Text>Schránka</Text>}
      </BootGate>,
    );

    expect(await screen.findByText('Aplikáciu sa nepodarilo spustiť')).toBeTruthy();
    await owner.release();
    await Promise.all(sessions.map((session) => session.connection.shutdown()));
  });
});
