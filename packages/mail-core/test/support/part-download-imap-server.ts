import { type AddressInfo, createServer, type Socket } from 'node:net';

export type PastEndAnswer = 'literal' | 'quoted' | 'nil' | 'omitted';

export interface PartDownloadOptions {
  readonly sectionBytes: number;
  readonly servedBytes?: number;
  readonly dropAtChunk?: number;
  readonly pastEnd?: PastEndAnswer;
  readonly repeatRows?: number;
  readonly strayRows?: number;
  readonly omitOnceAt?: number;
  readonly strayPadding?: number;
  readonly flagRowFirst?: boolean;
  readonly flagRowFromOffset?: number;
  readonly wrongSectionFromOffset?: number;
}

export interface SectionFetch {
  readonly connection: number;
  readonly start: number;
  readonly full?: boolean;
}

export interface PartDownloadImapServer {
  readonly port: number;
  connections(): number;
  sectionFetches(): SectionFetch[];
  bodyStructureFetches(): number;
  close(): Promise<void>;
}

const PAST_END: Readonly<Record<PastEndAnswer, string | null>> = {
  literal: '{0}\r\n',
  quoted: '""',
  nil: 'NIL',
  omitted: null,
};
const COMMAND = /^(\S+) (?:UID )?(\S+)(?: (.*))?$/i;
const SECTION_CHUNK = /BODY\.PEEK\[2\]<(\d+)\.(\d+)>/i;
const SECTION_FULL = /BODY\.PEEK\[2\](?!<)/i;
const MIME =
  'Content-Type: application/pdf; name="a.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n';
const ENVELOPE =
  '("Thu, 01 Jan 2026 00:00:00 +0000" "Scripted" NIL NIL NIL NIL NIL NIL NIL "<scripted@relay.test>")';
const PLAIN = '("TEXT" "PLAIN" ("CHARSET" "utf-8") NIL NIL "7BIT" 4 1 NIL NIL NIL NIL)';
const pdfLeaf = (bytes: number) =>
  `("APPLICATION" "PDF" ("NAME" "a.pdf") NIL NIL "BASE64" ${String(bytes)} NIL ("ATTACHMENT" ("FILENAME" "a.pdf")) NIL NIL)`;
const structure = (bytes: number) =>
  `(${PLAIN}${pdfLeaf(bytes)} "MIXED" ("BOUNDARY" "b") NIL NIL NIL)`;

const attributes = (items: string, options: PartDownloadOptions): string[] => {
  const upper = items.toUpperCase();
  return [
    ['RFC822.SIZE', `RFC822.SIZE ${String(options.sectionBytes + 500)}`],
    ['BODYSTRUCTURE', `BODYSTRUCTURE ${structure(options.sectionBytes)}`],
    ['ENVELOPE', `ENVELOPE ${ENVELOPE}`],
    ['BODY.PEEK[2.MIME]', `BODY[2.MIME] {${String(MIME.length)}}\r\n${MIME}`],
  ]
    .filter(([key = '']) => upper.includes(key))
    .map(([, value = '']) => value);
};

const chunkFrom = (items: string, from: number | undefined): boolean => {
  const match = SECTION_CHUNK.exec(items);
  return match !== null && from !== undefined && Number(match[1]) >= from;
};

const leadRowsBefore = (items: string, options: PartDownloadOptions): string => {
  const flagged = options.flagRowFirst === true || chunkFrom(items, options.flagRowFromOffset);
  const wrong = chunkFrom(items, options.wrongSectionFromOffset);
  return [
    flagged ? '* 1 FETCH (UID 1 FLAGS (\\Seen))\r\n' : '',
    wrong ? '* 1 FETCH (UID 1 BODY[3] {0}\r\n)\r\n' : '',
  ].join('');
};

export const startPartDownloadImapServer = async (
  options: PartDownloadOptions,
): Promise<PartDownloadImapServer> => {
  const open = new Set<Socket>();
  const fetches: SectionFetch[] = [];
  let accepted = 0;
  let structureFetches = 0;
  let dropped = false;
  let omittedOnce = false;

  const fullPiece = (items: string, connection: number): string => {
    if (!SECTION_FULL.test(items)) {
      return '';
    }
    fetches.push({ connection, start: 0, full: true });
    const served = options.servedBytes ?? options.sectionBytes;
    const empty = PAST_END[options.pastEnd ?? 'literal'];
    if (served === 0 && empty === null) {
      return '';
    }
    const value = served === 0 ? empty : `{${String(served)}}\r\n${'x'.repeat(served)}`;
    return ` BODY[2] ${value}`;
  };

  const chunkPiece = (items: string, connection: number): string | null => {
    const match = SECTION_CHUNK.exec(items);
    if (match === null) {
      return fullPiece(items, connection);
    }
    const start = Number(match[1]);
    fetches.push({ connection, start });
    const count = fetches.filter((entry) => entry.connection === connection).length;
    if (!dropped && options.dropAtChunk === count) {
      dropped = true;
      return null;
    }
    if (!omittedOnce && options.omitOnceAt === start) {
      omittedOnce = true;
      return '';
    }
    const served = options.servedBytes ?? options.sectionBytes;
    const bytes = Math.max(Math.min(Number(match[2]), served - start), 0);
    const empty = PAST_END[options.pastEnd ?? 'literal'];
    if (bytes === 0 && empty === null) {
      return '';
    }
    const value = bytes === 0 ? empty : `{${String(bytes)}}\r\n${'x'.repeat(bytes)}`;
    return ` BODY[2]<${String(start)}> ${value}`;
  };

  const fetch = (socket: Socket, tag: string, items: string, connection: number): void => {
    if (items.toUpperCase().includes('BODYSTRUCTURE')) {
      structureFetches += 1;
    }
    const chunk = chunkPiece(items, connection);
    if (chunk === null) {
      socket.destroy();
      return;
    }
    const listed = ['UID 1', ...attributes(items, options)].join(' ');
    const row = `* 1 FETCH (${listed}${chunk})\r\n`;
    const pad = options.strayPadding === undefined ? '' : ` $${'p'.repeat(options.strayPadding)}`;
    const stray = Array.from(
      { length: options.strayRows ?? 0 },
      (_, index) => `* 1 FETCH (UID ${String(index + 7)} FLAGS (\\Seen${pad}))\r\n`,
    ).join('');
    const rows = `${leadRowsBefore(items, options)}${row.repeat(options.repeatRows ?? 1)}`;
    socket.write(`${stray}${rows}${tag} OK FETCH completed\r\n`);
  };

  const respond = (socket: Socket, line: string, connection: number): void => {
    const [, tag = '*', command = '', args = ''] = COMMAND.exec(line) ?? [];
    const verb = command.toUpperCase();
    if (verb === 'FETCH') {
      fetch(socket, tag, args, connection);
      return;
    }
    if (verb === 'SELECT' || verb === 'EXAMINE') {
      const state = '* 1 EXISTS\r\n* OK [UIDVALIDITY 1] ok\r\n* OK [UIDNEXT 2] ok\r\n';
      socket.write(`${state}${tag} OK [READ-WRITE] SELECT completed\r\n`);
      return;
    }
    if (verb === 'LOGOUT') {
      socket.end(`* BYE\r\n${tag} OK LOGOUT completed\r\n`);
      return;
    }
    const capability = verb === 'CAPABILITY' ? '* CAPABILITY IMAP4rev1\r\n' : '';
    socket.write(`${capability}${tag} OK ${verb} completed\r\n`);
  };

  const server = createServer((socket) => {
    accepted += 1;
    const connection = accepted;
    open.add(socket);
    let pending = '';
    socket.on('error', () => undefined);
    socket.on('close', () => open.delete(socket));
    socket.on('data', (data: Buffer) => {
      const lines = `${pending}${data.toString('latin1')}`.split('\r\n');
      pending = lines.pop() ?? '';
      lines.forEach((line) => {
        respond(socket, line, connection);
      });
    });
    socket.write('* OK [CAPABILITY IMAP4rev1] scripted ready\r\n');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    port: (server.address() as AddressInfo).port,
    connections: () => accepted,
    sectionFetches: () => [...fetches],
    bodyStructureFetches: () => structureFetches,
    close: async () => {
      open.forEach((socket) => socket.destroy());
      await new Promise((resolve) => server.close(resolve));
    },
  };
};
