import { testInfra } from '@relay/config/test-infra';
import { describe, expect, it } from 'vitest';
import { createDevRoutes } from '../../src/sockets/dev-routes';
import { createDevTrust, isLoopbackHost } from '../../src/sockets/dev-trust';
import type { RawSocketFactory } from '../../src/sockets/raw-socket';
import { SocketHost } from '../../src/sockets/socket-host';
import type { SocketToWorker } from '../../src/sockets/socket-protocol';
import { nodeRawSocketFactory } from '../support/node-raw-socket-factory';
import { recordingRawSocketFactory } from '../support/recording-raw-socket-factory';
import { scriptedRawSocket } from '../support/scripted-raw-socket';
import { GREENMAIL_CERT_PEM } from '../support/test-certificates';

const { greenmail } = testInfra;

const GMAIL_IMAP = { host: 'imap.gmail.com', port: 993 };
const GREENMAIL_IMAPS = { host: '127.0.0.1', port: greenmail.imapsPort };

const textOf = (message: SocketToWorker): string =>
  message.type === 'data' ? Buffer.from(message.data, 'base64').toString('latin1') : '';

const refused = scriptedRawSocket({ throwOn: 'connect' });

const loopbackOnly: RawSocketFactory = {
  connect: (options, onConnect) =>
    isLoopbackHost(options.host)
      ? nodeRawSocketFactory.connect(options, onConnect)
      : refused.connect(options, onConnect),
};

const GMAIL_SMTP = { host: 'smtp.gmail.com', port: 465 };
const GREENMAIL_SMTPS = { host: '127.0.0.1', port: greenmail.smtpsPort };

const routedSocketHost = (pinnedPort: number, greeting: RegExp) => {
  const posted: SocketToWorker[] = [];
  const factory = recordingRawSocketFactory(loopbackOnly);
  let settle: () => void = () => undefined;
  const settled = new Promise<void>((resolve) => {
    settle = resolve;
  });
  const host = new SocketHost(
    factory,
    (message) => {
      posted.push(message);
      if (message.type === 'closed' || greeting.test(textOf(message))) {
        settle();
      }
      return true;
    },
    createDevTrust([{ port: pinnedPort, certificatePem: GREENMAIL_CERT_PEM }]),
    () => undefined,
    createDevRoutes([
      { from: GMAIL_IMAP, to: GREENMAIL_IMAPS },
      { from: GMAIL_SMTP, to: GREENMAIL_SMTPS },
    ]),
  );
  return { host, factory, posted, settled };
};

describe('dev routes', () => {
  it('connects a routed host to its loopback target with the pinned certificate', async () => {
    const { host, factory, posted, settled } = routedSocketHost(greenmail.imapsPort, /^\* OK/);

    host.receive({
      type: 'connect',
      id: 1,
      ...GMAIL_IMAP,
      tls: true,
      servername: 'imap.gmail.com',
    });
    await settled;
    host.closeAll();

    expect(factory.connects).toEqual([
      {
        ...GREENMAIL_IMAPS,
        tls: { servername: '127.0.0.1', pinnedCertificatePem: GREENMAIL_CERT_PEM },
      },
    ]);
    expect(posted[0]).toEqual({ type: 'connected', id: 1, authorized: true });
    expect(posted.map(textOf).join('')).toMatch(/^\* OK/);
  });

  it('verifies the loopback target when a routed plain socket upgrades', async () => {
    const { host, factory, posted, settled } = routedSocketHost(greenmail.smtpsPort, /^220 /m);

    host.receive({ type: 'connect', id: 2, ...GMAIL_SMTP, tls: false });
    host.receive({ type: 'upgrade', id: 2, servername: 'smtp.gmail.com' });
    await settled;
    host.closeAll();

    expect(factory.connects).toEqual([
      GREENMAIL_SMTPS,
      {
        ...GREENMAIL_SMTPS,
        tls: { servername: '127.0.0.1', pinnedCertificatePem: GREENMAIL_CERT_PEM },
      },
    ]);
    expect(posted.filter(({ type }) => type === 'error')).toEqual([]);
    expect(posted.map(textOf).join('')).toMatch(/^220 /m);
  });

  it('leaves other hosts alone', () => {
    const routes = createDevRoutes([{ from: GMAIL_IMAP, to: GREENMAIL_IMAPS }]);

    expect(routes.routeFor('IMAP.Gmail.com', 993)).toEqual(GREENMAIL_IMAPS);
    expect(routes.routeFor('imap.gmail.com', 143)).toEqual({ host: 'imap.gmail.com', port: 143 });
    expect(routes.routeFor('smtp.gmail.com', 993)).toEqual({ host: 'smtp.gmail.com', port: 993 });
    expect(routes.routeFor('imap.relay.test', 993)).toEqual({ host: 'imap.relay.test', port: 993 });
  });

  it('refuses a route to a host that is not loopback', () => {
    expect(() =>
      createDevRoutes([{ from: GMAIL_IMAP, to: { host: 'imap.relay.test', port: 3993 } }]),
    ).toThrow();
    expect(() => createDevRoutes([{ from: GREENMAIL_IMAPS, to: GREENMAIL_IMAPS }])).toThrow();
    expect(() =>
      createDevRoutes([{ from: GMAIL_IMAP, to: { host: '127.0.0.1', port: 0 } }]),
    ).toThrow();
    expect(() =>
      createDevRoutes([{ from: { host: 'imap.gmail.com', port: 65_536 }, to: GREENMAIL_IMAPS }]),
    ).toThrow();
  });

  it('refuses two routes for the same host and port', () => {
    expect(() =>
      createDevRoutes([
        { from: GMAIL_IMAP, to: GREENMAIL_IMAPS },
        { from: { host: 'IMAP.GMAIL.COM', port: 993 }, to: { host: 'localhost', port: 3143 } },
      ]),
    ).toThrow();
  });
});
