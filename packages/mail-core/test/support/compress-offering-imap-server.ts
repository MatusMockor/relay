import { type AddressInfo, createServer, type Socket } from 'node:net';
import { listenOnLoopback } from './loopback-listen';
import { constants, createDeflateRaw, createInflateRaw } from 'node:zlib';

export interface CompressOfferingImapServer {
  readonly port: number;
  commands(): string[];
  compressedSessions(): number;
  close(): Promise<void>;
}

const COMMAND = /^(\S+) (\S+)/;
const GREETING_CAPABILITIES = 'IMAP4rev1';
const AUTHENTICATED_CAPABILITIES = 'IMAP4rev1 COMPRESS=DEFLATE';

interface Session {
  send(text: string): void;
  compress(): void;
  readonly authenticated: boolean;
  authenticate(): void;
}

const reply = (session: Session, tag: string, verb: string): string => {
  if (verb === 'LOGIN') {
    session.authenticate();
    return `${tag} OK [CAPABILITY ${AUTHENTICATED_CAPABILITIES}] LOGIN completed\r\n`;
  }
  if (verb === 'CAPABILITY') {
    const capabilities = session.authenticated ? AUTHENTICATED_CAPABILITIES : GREETING_CAPABILITIES;
    return `* CAPABILITY ${capabilities}\r\n${tag} OK CAPABILITY completed\r\n`;
  }
  if (verb === 'LIST') {
    return `* LIST (\\HasNoChildren) "/" INBOX\r\n${tag} OK LIST completed\r\n`;
  }
  if (verb === 'LOGOUT') {
    return `* BYE logging out\r\n${tag} OK LOGOUT completed\r\n`;
  }
  return `${tag} OK ${verb} completed\r\n`;
};

const openSession = (socket: Socket, onLine: (session: Session, line: string) => void): void => {
  let pending = '';
  let authenticated = false;
  let send = (text: string): void => {
    socket.write(text);
  };
  const onText = (chunk: Buffer): void => {
    const lines = `${pending}${chunk.toString('latin1')}`.split('\r\n');
    pending = lines.pop() ?? '';
    lines.forEach((line) => {
      onLine(session, line);
    });
  };
  const session: Session = {
    send: (text) => {
      send(text);
    },
    compress: () => {
      const deflate = createDeflateRaw();
      const inflate = createInflateRaw();
      deflate.on('data', (data: Buffer) => socket.write(data));
      inflate.on('error', () => socket.destroy());
      send = (text) => {
        deflate.write(text);
        deflate.flush(constants.Z_SYNC_FLUSH);
      };
      socket.off('data', onText);
      pending = '';
      socket.pipe(inflate).on('data', onText);
    },
    get authenticated() {
      return authenticated;
    },
    authenticate: () => {
      authenticated = true;
    },
  };
  socket.on('error', () => undefined);
  socket.on('data', onText);
  send(`* OK [CAPABILITY ${GREETING_CAPABILITIES}] compress offering ready\r\n`);
};

export const startCompressOfferingImapServer = async (): Promise<CompressOfferingImapServer> => {
  const sockets = new Set<Socket>();
  const received: string[] = [];
  let compressed = 0;

  const onLine = (session: Session, line: string): void => {
    received.push(line);
    const [, tag = '*', command = ''] = COMMAND.exec(line) ?? [];
    const verb = command.toUpperCase();
    if (verb !== 'COMPRESS') {
      session.send(reply(session, tag, verb));
      return;
    }
    session.send(`${tag} OK DEFLATE active\r\n`);
    session.compress();
    compressed += 1;
  };

  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    openSession(socket, onLine);
  });
  await listenOnLoopback(server);

  return {
    port: (server.address() as AddressInfo).port,
    commands: () => [...received],
    compressedSessions: () => compressed,
    close: async () => {
      sockets.forEach((socket) => socket.destroy());
      await new Promise((resolve) => server.close(resolve));
    },
  };
};
