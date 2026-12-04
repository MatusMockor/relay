import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import { testInfra } from '@relay/config/test-infra';
import type { CoreConnection, CoreHostInput } from '@relay/mobile-core';
import { createDevTrust, type DevTrust, NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import {
  routeCommonJsSocketsToShims,
  STARTTLS_CERT_PEM,
  startStartTlsServer,
  TEST_TRUST_PINS,
} from '@relay/react-native-node/testing';
import { openDatabase } from '@relay/store-sqlite';
import { screen } from '@testing-library/react-native';
import { runInProcessCore } from '../../../core/run-in-process-core';
import {
  fillAccount,
  fillServers,
  openAddAccount,
  type ServerEntry,
  submitAccount,
} from '../../../../test/support/account-form-driver';
import { memoryPlatform } from '../../../../test/support/memory-platform';
import { renderApp } from '../../../../test/support/render-app';

const { greenmail } = testInfra;
const CONNECT_TIMEOUT = { timeout: 20_000 };
const GREENMAIL_IMAPS: ServerEntry = {
  host: greenmail.host,
  port: String(greenmail.imapsPort),
  security: 'TLS',
};
const GREENMAIL_SMTPS: ServerEntry = {
  host: greenmail.host,
  port: String(greenmail.smtpsPort),
  security: 'TLS',
};
const CLOSED_PORT: ServerEntry = { host: '127.0.0.1', port: '1', security: 'TLS' };

jest.setTimeout(40_000);

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

describe('add account against GreenMail', () => {
  const cleanups: (() => Promise<void>)[] = [];
  let restoreSockets: () => void = () => undefined;

  beforeAll(() => {
    restoreSockets = routeCommonJsSocketsToShims();
  });

  afterAll(() => {
    restoreSockets();
  });

  afterEach(async () => {
    await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
  });

  const startCore = async (trust: DevTrust): Promise<MailClient> => {
    const connection: CoreConnection = runInProcessCore(memoryPlatform(trust), memoryDatabase);
    cleanups.push(() => connection.shutdown());
    await connection.ready;
    return createLocalMailClient(connection.bridge);
  };

  const addAccount = async (
    client: MailClient,
    password: string,
    imap: ServerEntry,
    smtp: ServerEntry,
  ): Promise<void> => {
    await renderApp(client);
    await openAddAccount();
    await fillAccount(greenmail.user.email, password);
    await fillServers(imap, smtp);
    await submitAccount();
  };

  it('adds a GreenMail account', async () => {
    const client = await startCore(createDevTrust(TEST_TRUST_PINS));

    await addAccount(client, greenmail.user.password, GREENMAIL_IMAPS, GREENMAIL_SMTPS);

    expect(await screen.findByText('Doručená pošta', {}, CONNECT_TIMEOUT)).toBeTruthy();
    const accounts = await client.listAccounts();
    expect(accounts.map((account) => account.email)).toEqual([greenmail.user.email]);
  });

  it('shows the login problem for a wrong password and saves nothing', async () => {
    const rejecting = await startStartTlsServer({ protocol: 'smtp', acceptsCredentials: false });
    cleanups.push(() => rejecting.close());
    const trust = createDevTrust([
      ...TEST_TRUST_PINS,
      { port: rejecting.port, certificatePem: STARTTLS_CERT_PEM },
    ]);
    const client = await startCore(trust);

    await addAccount(client, 'zle-heslo', GREENMAIL_IMAPS, {
      host: '127.0.0.1',
      port: String(rejecting.port),
      security: 'STARTTLS',
    });

    expect(
      await screen.findByText(
        'Prihlásenie zlyhalo. Skontroluj e-mail a heslo.',
        {},
        CONNECT_TIMEOUT,
      ),
    ).toBeTruthy();
    expect(await client.listAccounts()).toEqual([]);
    expect(screen.getByLabelText('E-mail')).toHaveDisplayValue(greenmail.user.email);
    expect(screen.getByLabelText('Heslo')).toHaveDisplayValue('zle-heslo');
    expect(screen.getByLabelText('Port SMTP')).toHaveDisplayValue(String(rejecting.port));
  });

  it('shows the unreachable problem for a closed port', async () => {
    const client = await startCore(createDevTrust(TEST_TRUST_PINS));

    await addAccount(client, greenmail.user.password, CLOSED_PORT, GREENMAIL_SMTPS);

    expect(
      await screen.findByText(
        'Server 127.0.0.1 je nedostupný. Skontroluj adresu a port.',
        {},
        CONNECT_TIMEOUT,
      ),
    ).toBeTruthy();
    expect(await client.listAccounts()).toEqual([]);
    expect(screen.getByLabelText('Port IMAP')).toHaveDisplayValue('1');
  });

  it('shows the certificate problem when the GreenMail certificate is not trusted', async () => {
    const client = await startCore(NO_DEV_TRUST);

    await addAccount(client, greenmail.user.password, GREENMAIL_IMAPS, GREENMAIL_SMTPS);

    expect(
      await screen.findByText('IMAP: Certifikát servera nie je dôveryhodný.', {}, CONNECT_TIMEOUT),
    ).toBeTruthy();
    expect(screen.getByText('SMTP: Certifikát servera nie je dôveryhodný.')).toBeTruthy();
    expect(await client.listAccounts()).toEqual([]);
  });
});
