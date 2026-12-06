import { type AddressInfo, createServer, type Server, type Socket } from 'node:net';
import { createServer as createTlsServer } from 'node:tls';

export interface LostReplySmtpServer {
  readonly port: number;
  accepted(): number;
  close(): Promise<void>;
}

export interface LostReplySmtpOptions {
  readonly reject?: number;
  readonly hold?: boolean;
  readonly partialReply?: string;
  readonly closeAt?: 'MAIL' | 'RCPT' | 'DATA';
  readonly tls?: { readonly cert: string; readonly key: string };
}

const END_OF_DATA = '\r\n.\r\n';

const COMMAND_REPLIES: readonly (readonly [string, string])[] = [
  ['EHLO', '250-lost-reply.test\r\n250 8BITMIME\r\n'],
  ['HELO', '250 lost-reply.test\r\n'],
  ['MAIL', '250 OK\r\n'],
  ['RCPT', '250 OK\r\n'],
  ['RSET', '250 OK\r\n'],
  ['NOOP', '250 OK\r\n'],
];

const replyTo = (line: string): string => {
  const verb = line.slice(0, 4).toUpperCase();
  const known = COMMAND_REPLIES.find(([command]) => command === verb);
  return known === undefined ? '502 Not implemented\r\n' : known[1];
};

const serve = (client: Socket, options: LostReplySmtpOptions, accept: () => void): void => {
  let buffer = '';
  let inData = false;
  const finishData = (): boolean => {
    const end = buffer.indexOf(END_OF_DATA);
    if (end === -1) {
      return false;
    }
    buffer = buffer.slice(end + END_OF_DATA.length);
    inData = false;
    accept();
    if (options.hold === true) {
      return false;
    }
    if (options.partialReply !== undefined) {
      client.end(options.partialReply);
      return false;
    }
    if (options.reject === undefined) {
      client.end();
      return false;
    }
    client.write(`${String(options.reject)} Message rejected\r\n`);
    return true;
  };
  const answer = (line: string): void => {
    const verb = line.slice(0, 4).toUpperCase();
    if (verb === options.closeAt) {
      client.end();
      return;
    }
    if (verb === 'DATA') {
      inData = true;
      buffer = `\r\n${buffer}`;
      client.write('354 End data with <CR><LF>.<CR><LF>\r\n');
      return;
    }
    if (verb === 'QUIT') {
      client.end('221 Bye\r\n');
      return;
    }
    client.write(replyTo(line));
  };
  const drain = (): void => {
    if (inData) {
      if (finishData()) {
        drain();
      }
      return;
    }
    const end = buffer.indexOf('\r\n');
    if (end === -1) {
      return;
    }
    const line = buffer.slice(0, end);
    buffer = buffer.slice(end + 2);
    answer(line);
    drain();
  };
  client.setEncoding('latin1');
  client.on('data', (chunk: string) => {
    buffer += chunk;
    drain();
  });
  client.write('220 lost-reply.test ESMTP\r\n');
};

export const startLostReplySmtpServer = async (
  options: LostReplySmtpOptions = {},
): Promise<LostReplySmtpServer> => {
  const clients = new Set<Socket>();
  let accepted = 0;
  const connected = (client: Socket): void => {
    clients.add(client);
    client.on('error', () => undefined);
    client.on('close', () => clients.delete(client));
    serve(client, options, () => {
      accepted += 1;
    });
  };
  const server: Server =
    options.tls === undefined ? createServer(connected) : createTlsServer(options.tls, connected);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: (server.address() as AddressInfo).port,
    accepted: () => accepted,
    close: async () => {
      clients.forEach((client) => client.destroy());
      await new Promise((resolve) => server.close(resolve));
    },
  };
};
