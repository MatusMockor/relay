import net from 'node:net';
import tls from 'node:tls';
import { type Dialect, DIALECTS, GREETINGS, type Session } from './starttls-dialects';
import { type ForwardTarget, forwardUpgraded } from './starttls-forward';
import { writeSplitReply } from './starttls-split-reply';
import { STARTTLS_CERT_PEM, STARTTLS_KEY_PEM } from './test-certificates';

export type { StartTlsProtocol } from './starttls-dialects';
export type { ForwardTarget } from './starttls-forward';

interface CommonServerOptions {
  readonly port?: number;
  readonly acceptsCredentials?: boolean;
  readonly splitReplies?: boolean;
}

export type StartTlsServerOptions = CommonServerOptions &
  (
    | { readonly protocol: 'imap'; readonly forwardTo?: ForwardTarget }
    | { readonly protocol: 'smtp'; readonly forwardTo?: never }
  );

interface SessionBehavior {
  readonly acceptsCredentials: boolean;
  readonly splitReplies: boolean;
  readonly forwardTo: ForwardTarget | undefined;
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
  behavior: SessionBehavior,
): void => {
  let socket: net.Socket = plain;
  let secure = false;
  let buffered = '';
  let continuation: { lines: readonly string[]; remaining: number } | undefined;
  const textOf = (lines: readonly string[]): string => lines.map((line) => `${line}\r\n`).join('');
  const write = (lines: readonly string[]): void => {
    socket.write(textOf(lines));
  };
  const upgrade = (): void => {
    socket.off('data', onData);
    socket = new tls.TLSSocket(plain, {
      isServer: true,
      key: STARTTLS_KEY_PEM,
      cert: STARTTLS_CERT_PEM,
    });
    socket.on('error', () => undefined);
    secure = true;
    if (behavior.forwardTo !== undefined) {
      forwardUpgraded(socket, plain, behavior.forwardTo);
      return;
    }
    socket.on('data', onData);
  };
  const session = (): Session => ({
    secure,
    acceptsCredentials: behavior.acceptsCredentials,
    reply: write,
    upgradeAfter: (lines) => {
      if (behavior.splitReplies) {
        writeSplitReply(socket, textOf(lines), upgrade);
        return;
      }
      write(lines);
      upgrade();
    },
    quit: (lines) => {
      socket.end(textOf(lines));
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
  splitReplies = false,
  forwardTo,
}: StartTlsServerOptions): Promise<StartTlsServer> => {
  const commands: ReceivedCommand[] = [];
  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.write(`${GREETINGS[protocol]}\r\n`);
    serve(socket, DIALECTS[protocol], commands, { acceptsCredentials, splitReplies, forwardTo });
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
