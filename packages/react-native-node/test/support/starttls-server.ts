import net from 'node:net';
import tls from 'node:tls';
import {
  type Dialect,
  DIALECTS,
  GREETINGS,
  type Session,
  type StartTlsProtocol,
} from './starttls-dialects';
import { STARTTLS_CERT_PEM, STARTTLS_KEY_PEM } from './test-certificates';

export type { StartTlsProtocol } from './starttls-dialects';

export interface StartTlsServerOptions {
  readonly protocol: StartTlsProtocol;
  readonly port?: number;
  readonly acceptsCredentials?: boolean;
}

export interface ReceivedCommand {
  readonly line: string;
  readonly secure: boolean;
}

export interface StartTlsServer {
  readonly port: number;
  readonly commands: readonly ReceivedCommand[];
  close(): Promise<void>;
}

const serve = (
  plain: net.Socket,
  dialect: Dialect,
  commands: ReceivedCommand[],
  acceptsCredentials: boolean,
): void => {
  let socket: net.Socket = plain;
  let secure = false;
  let buffered = '';
  let continuation: { lines: readonly string[]; remaining: number } | undefined;
  const write = (lines: readonly string[]): void => {
    socket.write(lines.map((line) => `${line}\r\n`).join(''));
  };
  const session = (): Session => ({
    secure,
    acceptsCredentials,
    reply: write,
    upgrade: () => {
      socket.off('data', onData);
      socket = new tls.TLSSocket(plain, {
        isServer: true,
        key: STARTTLS_KEY_PEM,
        cert: STARTTLS_CERT_PEM,
      });
      socket.on('error', () => undefined);
      secure = true;
      socket.on('data', onData);
    },
    quit: (lines) => {
      socket.end(lines.map((line) => `${line}\r\n`).join(''));
    },
    expectContinuation: (lines, remaining) => {
      continuation = { lines, remaining };
    },
  });
  const handleLine = (line: string): void => {
    commands.push({ line, secure });
    if (continuation === undefined) {
      dialect(line, session());
      return;
    }
    continuation.remaining -= 1;
    const reply = continuation.lines[continuation.lines.length - 1 - continuation.remaining];
    continuation = continuation.remaining === 0 ? undefined : continuation;
    write(reply === undefined ? [] : [reply]);
  };
  function onData(chunk: Buffer): void {
    const lines = `${buffered}${chunk.toString('latin1')}`.split('\r\n');
    buffered = lines.pop() ?? '';
    lines.forEach(handleLine);
  }
  plain.on('error', () => undefined);
  plain.on('data', onData);
};

export const startStartTlsServer = async ({
  protocol,
  port = 0,
  acceptsCredentials = true,
}: StartTlsServerOptions): Promise<StartTlsServer> => {
  const commands: ReceivedCommand[] = [];
  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.write(`${GREETINGS[protocol]}\r\n`);
    serve(socket, DIALECTS[protocol], commands, acceptsCredentials);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address();
  return {
    port: typeof address === 'object' && address !== null ? address.port : port,
    commands,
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
