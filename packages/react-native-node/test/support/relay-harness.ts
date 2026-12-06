import { randomBytes } from 'node:crypto';
import nodeTls from 'node:tls';
import { testInfra } from '@relay/config/test-infra';
import { createTransport } from 'nodemailer';
import { expect } from 'vitest';
import type { DevTrust } from '../../src/sockets/dev-trust';
import type { RelaySocket } from '../../src/sockets/relay-socket';
import { SocketHost } from '../../src/sockets/socket-host';
import { createSocketLink, installSocketLink } from '../../src/sockets/socket-link';
import * as tlsShim from '../../src/sockets/tls-shim';
import { nodeRawSocketFactory } from './node-raw-socket-factory';
import {
  type RecordingRawSocketFactory,
  recordingRawSocketFactory,
} from './recording-raw-socket-factory';

const { greenmail } = testInfra;

export interface Relay {
  readonly factory: RecordingRawSocketFactory;
  readonly logs: string[];
  close(): void;
}

const later = (job: () => void): void => {
  setImmediate(job);
};

export const startRelay = (trust: DevTrust): Relay => {
  const factory = recordingRawSocketFactory(nodeRawSocketFactory);
  const logs: string[] = [];
  const log = (level: string, line: string): void => {
    logs.push(`${level} ${line}`);
  };
  const link = createSocketLink((message) => {
    later(() => {
      host.receive(message);
    });
    return true;
  }, log);
  const host = new SocketHost(
    factory,
    (message) => {
      later(() => {
        link.receive(message);
      });
      return true;
    },
    trust,
    log,
  );
  installSocketLink(link);
  return {
    factory,
    logs,
    close: () => {
      host.closeAll();
    },
  };
};

export const routeNodeTlsToShim = (): (() => void) => {
  const original: unknown = Reflect.get(nodeTls, 'connect');
  Reflect.set(nodeTls, 'connect', tlsShim.connect);
  return () => {
    Reflect.set(nodeTls, 'connect', original);
  };
};

export class Conversation {
  private text = '';
  private readonly waiters = new Set<() => void>();

  constructor(private readonly socket: RelaySocket) {
    socket.on('data', (chunk: Uint8Array) => {
      this.text += Buffer.from(chunk).toString('latin1');
      this.waiters.forEach((waiter) => {
        waiter();
      });
    });
  }

  async waitFor(pattern: RegExp): Promise<string> {
    return new Promise((resolve, reject) => {
      const check = (): void => {
        const match = pattern.exec(this.text);
        if (match === null) {
          return;
        }
        this.waiters.delete(check);
        this.socket.off('error', reject);
        const end = match.index + match[0].length;
        const seen = this.text.slice(0, end);
        this.text = this.text.slice(end);
        resolve(seen);
      };
      this.socket.once('error', reject);
      this.waiters.add(check);
      check();
    });
  }

  async command(tag: string, command: string): Promise<string> {
    this.socket.write(`${tag} ${command}\r\n`);
    return this.waitFor(new RegExp(`^${tag} [^\\r]*\\r\\n`, 'm'));
  }
}

export interface MailAccount {
  readonly email: string;
  readonly password: string;
  remove(): Promise<void>;
}

export const createMailAccount = async (): Promise<MailAccount> => {
  const email = `rn-sockets-${randomBytes(6).toString('hex')}@relay.test`;
  const password = `pw-${randomBytes(6).toString('hex')}`;
  const response = await fetch(`${greenmail.apiUrl}/api/user`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, login: email, password }),
  });
  expect(response.status).toBe(200);
  return {
    email,
    password,
    remove: async () => {
      await fetch(`${greenmail.apiUrl}/api/user/${encodeURIComponent(email)}`, {
        method: 'DELETE',
      });
    },
  };
};

export const deliverPlainMail = async (account: MailAccount, subject: string): Promise<void> => {
  const transport = createTransport({
    host: greenmail.host,
    port: greenmail.smtpPort,
    secure: false,
    auth: { user: account.email, pass: account.password },
  });
  await transport.sendMail({ from: account.email, to: account.email, subject, text: subject });
  transport.close();
};
