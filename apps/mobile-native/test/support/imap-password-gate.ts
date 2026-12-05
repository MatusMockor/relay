import net from 'node:net';
import tls from 'node:tls';
import { testInfra } from '@relay/config/test-infra';
import type { DevTrustPin } from '@relay/react-native-node/sockets';
import { STARTTLS_CERT_PEM, STARTTLS_KEY_PEM } from '@relay/react-native-node/testing';

const { greenmail } = testInfra;
const LOGIN = /^(\S+) LOGIN (?:"(?:[^"\\]|\\.)*"|\S+) (?:"((?:[^"\\]|\\.)*)"|(\S+))$/i;
const AUTH_COMMAND = /^(\S+) (?:LOGIN|AUTHENTICATE)(?: |$)/i;
const LITERAL_END = /\{\d+\+?\}$/;
const CAPABILITY_LINE = /^\S+ (?:OK \[)?CAPABILITY /i;
const HIDDEN_CAPABILITIES =
  / (?:AUTH=\S+?|COMPRESS=\S+?|SASL-IR|STARTTLS|LOGINDISABLED)(?=[ \]]|$)/gi;

export interface ImapPasswordGate {
  readonly host: string;
  readonly port: number;
  readonly pin: DevTrustPin;
  accept(password: string): void;
  disconnect(): void;
  close(): Promise<void>;
}

const unquoted = (value: string): string => value.replace(/\\(.)/g, '$1');

const passwordOf = (line: string): string | null => {
  const login = LITERAL_END.test(line) ? null : LOGIN.exec(line);
  return login === null ? null : unquoted(login[2] ?? login[3] ?? '');
};

const serverLine = (line: string): string =>
  CAPABILITY_LINE.test(line) ? line.replace(HIDDEN_CAPABILITIES, '') : line;

const splitLines = (buffered: string, chunk: Buffer): { lines: string[]; rest: string } => {
  const lines = `${buffered}${chunk.toString('latin1')}`.split('\r\n');
  return { lines, rest: lines.pop() ?? '' };
};

const relay = (client: tls.TLSSocket, expected: () => string): void => {
  const upstream = new net.Socket();
  let fromServer = '';
  let fromClient = '';
  let authenticated = false;
  const forward = (line: string): void => {
    upstream.write(`${line}\r\n`, 'latin1');
  };
  const handleClientLine = (line: string): void => {
    const command = authenticated ? null : AUTH_COMMAND.exec(line);
    if (command === null) {
      forward(line);
      return;
    }
    if (passwordOf(line) !== expected()) {
      client.write(`${command[1] ?? '*'} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`);
      return;
    }
    authenticated = true;
    forward(line);
  };
  upstream.on('data', (chunk: Buffer) => {
    const { lines, rest } = splitLines(fromServer, chunk);
    fromServer = rest;
    client.write(lines.map((line) => `${serverLine(line)}\r\n`).join(''), 'latin1');
  });
  client.on('data', (chunk: Buffer) => {
    const { lines, rest } = splitLines(fromClient, chunk);
    fromClient = rest;
    lines.forEach(handleClientLine);
  });
  upstream.on('error', () => client.destroy());
  client.on('error', () => upstream.destroy());
  upstream.on('close', () => client.destroy());
  client.on('close', () => upstream.destroy());
  upstream.connect(greenmail.imapPort, greenmail.host);
};

export const startImapPasswordGate = async (
  password: string,
  listenPort = 0,
): Promise<ImapPasswordGate> => {
  let expected = password;
  const sockets = new Set<tls.TLSSocket>();
  const server = tls.createServer({ key: STARTTLS_KEY_PEM, cert: STARTTLS_CERT_PEM }, (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    relay(socket, () => expected);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(listenPort, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  return {
    host: '127.0.0.1',
    port,
    pin: { port, certificatePem: STARTTLS_CERT_PEM },
    accept: (next) => {
      expected = next;
    },
    disconnect: () => {
      sockets.forEach((socket) => socket.destroy());
    },
    close: async () => {
      sockets.forEach((socket) => socket.destroy());
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      });
    },
  };
};
