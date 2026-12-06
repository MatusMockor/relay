import net from 'node:net';
import { testInfra } from '@relay/config/test-infra';
import { ImapFlow } from 'imapflow';
import { afterEach, describe, expect, expectTypeOf, it } from 'vitest';
import { createMailAccount } from '../support/relay-harness';
import {
  type ForwardTarget,
  startStartTlsServer,
  type StartTlsServerOptions,
} from '../support/starttls-server';
import { writeSplitReply } from '../support/starttls-split-reply';
import { STARTTLS_CERT_PEM } from '../support/test-certificates';

const { greenmail } = testInfra;

const STARTTLS_REPLY = 'A1 OK Begin TLS negotiation now\r\n';

interface RawClient {
  readonly chunks: string[];
  until(text: string): Promise<void>;
  write(text: string): void;
  destroy(): void;
}

const rawClient = async (port: number): Promise<RawClient> => {
  const socket = net.connect(port, '127.0.0.1');
  const chunks: string[] = [];
  const waiters: (() => void)[] = [];
  socket.on('data', (chunk: Buffer) => {
    chunks.push(chunk.toString('latin1'));
    waiters.splice(0).forEach((wake) => {
      wake();
    });
  });
  await new Promise<void>((resolve) => socket.once('connect', resolve));
  const until = async (text: string): Promise<void> => {
    while (!chunks.join('').includes(text)) {
      await new Promise<void>((resolve) => waiters.push(resolve));
    }
  };
  return {
    chunks,
    until,
    write: (text) => {
      socket.write(text);
    },
    destroy: () => {
      socket.destroy();
    },
  };
};

describe('startStartTlsServer', () => {
  const cleanups: (() => Promise<void> | void)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const server = async (options: StartTlsServerOptions) => {
    const started = await startStartTlsServer(options);
    cleanups.push(() => started.close());
    return started;
  };

  it('rejects when its port is already taken', async () => {
    const first = await server({ protocol: 'smtp' });

    const second = startStartTlsServer({ protocol: 'smtp', port: first.port });

    await expect(second).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });

  it('accepts forwardTo only for IMAP', () => {
    expectTypeOf<{
      protocol: 'imap';
      forwardTo: ForwardTarget;
    }>().toExtend<StartTlsServerOptions>();
    expectTypeOf<{
      protocol: 'smtp';
      forwardTo: ForwardTarget;
    }>().not.toExtend<StartTlsServerOptions>();
  });

  it('splits the STARTTLS reply over separate writes when asked', async () => {
    const started = await server({ protocol: 'imap', splitReplies: true });
    const client = await rawClient(started.port);
    cleanups.push(() => {
      client.destroy();
    });
    await client.until('\r\n');
    const afterGreeting = client.chunks.length;

    client.write('A1 STARTTLS\r\n');
    await client.until(STARTTLS_REPLY);

    expect(client.chunks.slice(afterGreeting).join('')).toBe(STARTTLS_REPLY);
  });

  it('writes a split reply as separate socket writes', async () => {
    const writes: string[] = [];
    const socket = {
      destroyed: false,
      setNoDelay: () => undefined,
      write: (text: string) => writes.push(text),
    };

    await new Promise<void>((resolve) => {
      writeSplitReply(socket, STARTTLS_REPLY, resolve);
    });

    expect(writes.join('')).toBe(STARTTLS_REPLY);
    expect(writes.length).toBeGreaterThan(1);
    expect(writes[0]).not.toContain('\r\n');
  });

  it('forwards an upgraded IMAP session', async () => {
    const account = await createMailAccount();
    cleanups.push(() => account.remove());
    const front = await server({
      protocol: 'imap',
      splitReplies: true,
      forwardTo: { host: greenmail.host, port: greenmail.imapPort },
    });
    const client = new ImapFlow({
      host: '127.0.0.1',
      port: front.port,
      secure: false,
      doSTARTTLS: true,
      auth: { user: account.email, pass: account.password },
      tls: { ca: STARTTLS_CERT_PEM },
      logger: false,
    });

    await client.connect();
    const mailboxes = await client.list();
    await client.logout();

    expect(mailboxes.map((mailbox) => mailbox.path)).toContain('INBOX');
    expect(front.commands.filter((command) => command.secure)).toEqual([]);
    expect(front.commands.at(-1)?.line).toMatch(/STARTTLS$/);
  });
});
