import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import type { SecretStore } from '@relay/local-runtime';
import {
  createInProcessChannelPair,
  type CoreHostInput,
  type DocumentName,
  type FromCore,
  type ToCore,
} from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { nodeRawSocketFactory } from '@relay/react-native-node/testing';
import { openDatabase } from '@relay/store-sqlite';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { connectAppSide } from '../../core/connect-app-side';
import type { MobilePlatform } from '../../core/mobile-platform';
import { runInProcessCore } from '../../core/run-in-process-core';
import { BootGate } from '../BootGate';
import type { MobileSession } from '../mobile-session';

class MemorySecrets implements SecretStore {
  private readonly values = new Map<string, string>();

  get(key: string): Promise<string | null> {
    return Promise.resolve(this.values.get(key) ?? null);
  }

  set(key: string, value: string): Promise<void> {
    this.values.set(key, value);
    return Promise.resolve();
  }

  delete(key: string): Promise<void> {
    this.values.delete(key);
    return Promise.resolve();
  }

  replace(key: string, expected: string, next: string): Promise<boolean> {
    if (this.values.get(key) !== expected) {
      return Promise.resolve(false);
    }
    this.values.set(key, next);
    return Promise.resolve(true);
  }
}

class MemoryDocuments {
  private readonly values = new Map<DocumentName, unknown>();

  read(name: DocumentName): Promise<unknown> {
    return Promise.resolve(this.values.get(name) ?? null);
  }

  write(name: DocumentName, value: unknown): Promise<void> {
    this.values.set(name, value);
    return Promise.resolve();
  }
}

const testPlatform = (logs: string[]): MobilePlatform => ({
  services: {
    secrets: new MemorySecrets(),
    documents: new MemoryDocuments(),
    urls: { open: () => Promise.resolve() },
  },
  sockets: nodeRawSocketFactory,
  trust: NO_DEV_TRUST,
  log: (level, line) => logs.push(`${level}: ${line}`),
});

const missingDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(join(tmpdir(), 'relay-missing-directory', 'relay.sqlite'), {
    transactionScope: 'explicit',
    readonly: true,
  });

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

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
      const session = { client: createLocalMailClient(connection.bridge), connection };
      sessions.push(session);
      return session;
    };
    const rendered: MailClient[] = [];

    await render(
      <BootGate compose={compose}>
        {(client) => {
          rendered.push(client);
          return <Text>Schránka</Text>;
        }}
      </BootGate>,
    );

    expect(await screen.findByText('Aplikáciu sa nepodarilo spustiť')).toBeTruthy();
    expect(screen.queryByText('Schránka')).toBeNull();

    await fireEvent.press(screen.getByText('Skúsiť znova'));

    expect(await screen.findByText('Schránka')).toBeTruthy();
    expect(sessions).toHaveLength(2);
    expect(rendered.at(-1)).toBe(sessions[1]?.client);
    await Promise.all(sessions.map((session) => session.connection.shutdown()));
  });

  it('shows the boot error when the core never reports ready', async () => {
    const sessions: MobileSession[] = [];
    const compose = (): MobileSession => {
      const silentCore = createInProcessChannelPair<FromCore, ToCore>();
      const connection = connectAppSide(silentCore.app, testPlatform([]));
      const session = { client: createLocalMailClient(connection.bridge), connection };
      sessions.push(session);
      return session;
    };

    await render(
      <BootGate compose={compose} bootTimeoutMs={10}>
        {() => <Text>Schránka</Text>}
      </BootGate>,
    );

    expect(await screen.findByText('Aplikáciu sa nepodarilo spustiť')).toBeTruthy();
    await Promise.all(sessions.map((session) => session.connection.shutdown()));
  });
});
