import { type AddressInfo, createServer, type Socket } from 'node:net';
import {
  type FetchPiece,
  type FetchScript,
  fetchResponse,
  leadResponse,
  literalChunks,
  type ScriptedStructure,
  uidsOf,
} from './over-returning-fetch';
import { type ScriptedRowOptions, scriptedRows } from './scripted-rows';

export interface OverReturningOptions extends ScriptedRowOptions {
  readonly literalBytes: number;
  readonly messages: number;
  readonly ignorePartial: boolean;
  readonly declaredSize?: number;
  readonly displaySize?: number;
  readonly structure?: ScriptedStructure;
  readonly sectionBytes?: Readonly<Record<string, number>>;
  readonly omitSections?: readonly string[];
  readonly dropBodyFetchesOf?: number;
  readonly silentSectionFetches?: boolean;
  readonly uidValidity?: number;
  readonly omitBodyStructure?: boolean;
  readonly declaredSizes?: Readonly<Record<number, number>>;
  readonly structurePadding?: number;
  readonly rejectLoginsAfter?: number;
  readonly internalDate?: string;
}

export interface OverReturningImapServer {
  readonly port: number;
  bytesSent(): number;
  connections(): number;
  commands(): string[];
  disconnected(): Promise<void>;
  close(): Promise<void>;
}

const COMMAND = /^(\S+) (?:UID )?(\S+)(?: (.*))?$/i;
const FETCH_ARGS = /^(\S+) (.*)$/;

export const startOverReturningImapServer = async (
  options: OverReturningOptions,
): Promise<OverReturningImapServer> => {
  const script: FetchScript = {
    declaredSize: 10,
    structure: 'plain',
    sectionBytes: {},
    omitSections: [],
    ...options,
    displaySize: options.displaySize ?? options.declaredSize ?? 10,
  };
  const open = new Set<Socket>();
  const idle: (() => void)[] = [];
  let sent = 0;
  let accepted = 0;
  const received: string[] = [];

  const writable = (socket: Socket): Promise<void> =>
    new Promise((resolve) => {
      const done = () => {
        socket.off('drain', done);
        socket.off('close', done);
        resolve();
      };
      socket.on('drain', done);
      socket.on('close', done);
    });

  const write = async (socket: Socket, data: string | Buffer): Promise<void> => {
    if (socket.destroyed) {
      return;
    }
    sent += Buffer.byteLength(data);
    if (!socket.write(data)) {
      await writable(socket);
    }
  };

  const writePiece = async (socket: Socket, piece: FetchPiece): Promise<void> => {
    if (typeof piece === 'string') {
      await write(socket, piece);
      return;
    }
    for (const chunk of literalChunks(piece.literal, script.structure)) {
      await write(socket, chunk);
    }
  };

  const fetch = async (socket: Socket, tag: string, args: string): Promise<void> => {
    const [, set = '', items = ''] = FETCH_ARGS.exec(args) ?? [];
    const uids = uidsOf(set, script.messages);
    const dropped = options.dropBodyFetchesOf;
    if (dropped !== undefined && uids.includes(dropped) && /BODY/i.test(items)) {
      socket.destroy();
      return;
    }
    if (options.silentSectionFetches === true && /BODY(?:\.PEEK)?\[/i.test(items)) {
      await write(socket, `${tag} OK FETCH completed\r\n`);
      return;
    }
    for (const row of scriptedRows(uids, items, options)) {
      const pieces =
        row.lead === null
          ? fetchResponse(row.uid, items, script)
          : leadResponse(row.uid, row.lead, items, script);
      for (const piece of pieces) {
        await writePiece(socket, piece);
      }
    }
    await write(socket, `${tag} OK FETCH completed\r\n`);
  };

  const respond = async (socket: Socket, line: string, connection: number): Promise<void> => {
    received.push(line);
    const [, tag = '*', command = '', args = ''] = COMMAND.exec(line) ?? [];
    const verb = command.toUpperCase();
    const refused = options.rejectLoginsAfter;
    if (verb === 'LOGIN' && refused !== undefined && connection > refused) {
      await write(socket, `${tag} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`);
      return;
    }
    if (verb === 'FETCH') {
      await fetch(socket, tag, args);
      return;
    }
    if (verb === 'SELECT' || verb === 'EXAMINE') {
      const validity = options.uidValidity ?? 1;
      const exists = `* ${script.messages} EXISTS\r\n* OK [UIDVALIDITY ${validity}] ok\r\n`;
      const next = `* OK [UIDNEXT ${script.messages + 1}] ok\r\n`;
      await write(socket, `${exists}${next}${tag} OK [READ-WRITE] SELECT completed\r\n`);
      return;
    }
    if (verb === 'LOGOUT') {
      await write(socket, `* BYE\r\n${tag} OK LOGOUT completed\r\n`);
      socket.end();
      return;
    }
    const capability = verb === 'CAPABILITY' ? '* CAPABILITY IMAP4rev1\r\n' : '';
    await write(socket, `${capability}${tag} OK ${verb} completed\r\n`);
  };

  const server = createServer((socket) => {
    accepted += 1;
    const connection = accepted;
    open.add(socket);
    let pending = '';
    let queue = Promise.resolve();
    socket.on('error', () => undefined);
    socket.on('close', () => {
      open.delete(socket);
      if (open.size === 0) {
        idle.splice(0).forEach((resolve) => {
          resolve();
        });
      }
    });
    socket.on('data', (data: Buffer) => {
      const lines = `${pending}${data.toString('latin1')}`.split('\r\n');
      pending = lines.pop() ?? '';
      lines.forEach((line) => {
        queue = queue.then(() => respond(socket, line, connection));
      });
    });
    void write(socket, '* OK [CAPABILITY IMAP4rev1] scripted ready\r\n');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    port: (server.address() as AddressInfo).port,
    bytesSent: () => sent,
    connections: () => accepted,
    commands: () => [...received],
    disconnected: () =>
      open.size === 0 ? Promise.resolve() : new Promise((resolve) => idle.push(resolve)),
    close: async () => {
      open.forEach((socket) => socket.destroy());
      await new Promise((resolve) => server.close(resolve));
    },
  };
};
