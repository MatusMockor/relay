import { readFileSync } from 'node:fs';
import { type AddressInfo, createServer, type Socket } from 'node:net';
import { join } from 'node:path';
import { TLSSocket } from 'node:tls';

export type SmtpTlsMode = 'implicit' | 'starttls';
export type SmtpCertificate = 'hostname' | 'address';

export interface SmtpTlsServer {
  readonly port: number;
  readonly servernames: readonly (string | false | null)[];
  readonly securedCommands: readonly string[];
  openConnections(): number;
  close(): Promise<void>;
}

const readFixture = (name: string): string =>
  readFileSync(join(import.meta.dirname, '..', 'fixtures', 'smtp-tls', name), 'utf8');

export const smtpCertificate = (certificate: SmtpCertificate): string =>
  readFixture(`${certificate}-cert.pem`);

const onCommand = (socket: Socket, handle: (command: string) => void): void => {
  let pending = '';
  socket.on('data', (chunk: Buffer) => {
    const lines = (pending + chunk.toString('latin1')).split('\r\n');
    pending = lines.pop() ?? '';
    lines.forEach(handle);
  });
};

export const startSmtpTlsServer = async (
  mode: SmtpTlsMode,
  certificate: SmtpCertificate,
): Promise<SmtpTlsServer> => {
  const identity = { key: readFixture('key.pem'), cert: smtpCertificate(certificate) };
  const clients = new Set<Socket>();
  const servernames: (string | false | null)[] = [];
  const securedCommands: string[] = [];

  const secure = (client: Socket, greeting = ''): void => {
    const secured = new TLSSocket(client, { isServer: true, ...identity });
    secured.on('error', () => client.destroy());
    secured.on('close', () => client.destroy());
    secured.on('secure', () => {
      servernames.push(secured.servername);
      secured.write(greeting);
    });
    onCommand(secured, (command) => {
      securedCommands.push(command);
      if (command === 'QUIT') {
        secured.end('221 Bye\r\n');
        return;
      }
      secured.write('250 OK\r\n');
    });
  };

  const offerStartTls = (client: Socket): void => {
    onCommand(client, (command) => {
      if (command !== 'STARTTLS') {
        client.write('250-relay.test\r\n250 STARTTLS\r\n');
        return;
      }
      client.removeAllListeners('data');
      client.write('220 Ready\r\n');
      secure(client);
    });
    client.write('220 relay.test\r\n');
  };

  const server = createServer((client) => {
    clients.add(client);
    client.on('error', () => undefined);
    client.on('close', () => clients.delete(client));
    if (mode === 'starttls') {
      offerStartTls(client);
      return;
    }
    secure(client, '220 relay.test\r\n');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: (server.address() as AddressInfo).port,
    servernames,
    securedCommands,
    openConnections: () => clients.size,
    close: async () => {
      clients.forEach((client) => client.destroy());
      await new Promise((resolve) => server.close(resolve));
    },
  };
};
