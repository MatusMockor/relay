import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { parseCommand } from '../gmail/imap-wire';
import { parseEntity } from './mime-tree';
import { fetchLine, requestedSections, type SectionFault, type StubMessage } from './section-fetch';

const CAPABILITIES = 'IMAP4rev1 UIDPLUS';

export interface SectionImapStub {
  readonly port: number;
  readonly commands: string[];
  readonly sections: Map<string, SectionFault>;
  readonly failing: Set<string>;
  sizes: Record<string, number>;
  uidValidity: number;
  add(source: Buffer): number;
  close(): Promise<void>;
}

const uidOf = (command: string): number => Number(/UID FETCH (\d+)/i.exec(command)?.[1] ?? 0);

class StubState {
  readonly messages: StubMessage[] = [];
  readonly commands: string[] = [];
  readonly sections = new Map<string, SectionFault>();
  readonly failing = new Set<string>();
  sizes: Record<string, number> = {};
  uidValidity = 7;

  respond(line: string): Buffer {
    const command = parseCommand(line);
    const tag = command.tag;
    const ok = (text: string) => Buffer.from(`${tag} OK ${text}\r\n`, 'latin1');
    if (command.name === 'LOGIN') {
      return ok(`[CAPABILITY ${CAPABILITIES}] Logged in`);
    }
    if (command.name === 'SELECT' || command.name === 'EXAMINE') {
      return Buffer.concat([Buffer.from(this.selected(), 'latin1'), ok('[READ-ONLY] done')]);
    }
    if (command.name === 'CAPABILITY') {
      return Buffer.concat([Buffer.from(`* CAPABILITY ${CAPABILITIES}\r\n`), ok('done')]);
    }
    if (command.name === 'LIST') {
      return Buffer.concat([Buffer.from('* LIST () "/" "INBOX"\r\n'), ok('done')]);
    }
    if (command.name === 'UID FETCH') {
      return this.fetch(tag, line);
    }
    return ok('done');
  }

  private selected(): string {
    const uidNext = Math.max(0, ...this.messages.map((message) => message.uid)) + 1;
    return [
      '* FLAGS (\\Seen)',
      `* ${String(this.messages.length)} EXISTS`,
      `* OK [UIDVALIDITY ${String(this.uidValidity)}] UIDs valid`,
      `* OK [UIDNEXT ${String(uidNext)}] next`,
      '',
    ].join('\r\n');
  }

  private fetch(tag: string, line: string): Buffer {
    if (requestedSections(line).some((section) => this.failing.has(section))) {
      return Buffer.from(`${tag} NO section unavailable\r\n`, 'latin1');
    }
    const index = this.messages.findIndex((message) => message.uid === uidOf(line));
    const message = this.messages[index];
    const faults = { sections: this.sections, sizes: this.sizes };
    const untagged =
      message === undefined ? Buffer.alloc(0) : fetchLine(index + 1, message, faults, line);
    return Buffer.concat([untagged, Buffer.from(`${tag} OK done\r\n`, 'latin1')]);
  }
}

const serve = (socket: Socket, state: StubState): void => {
  let buffer = '';
  socket.write(`* OK [CAPABILITY ${CAPABILITIES}] ready\r\n`);
  socket.on('error', () => undefined);
  socket.on('data', (data) => {
    buffer += data.toString('latin1');
    for (let end = buffer.indexOf('\r\n'); end !== -1; end = buffer.indexOf('\r\n')) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      state.commands.push(line);
      socket.write(state.respond(line));
      if (/^\S+ LOGOUT/i.test(line)) {
        socket.end();
      }
    }
  });
};

export const startSectionImapStub = async (): Promise<SectionImapStub> => {
  const state = new StubState();
  const sockets = new Set<Socket>();
  const server: Server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    serve(socket, state);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    port,
    commands: state.commands,
    sections: state.sections,
    failing: state.failing,
    get sizes() {
      return state.sizes;
    },
    set sizes(value) {
      state.sizes = value;
    },
    get uidValidity() {
      return state.uidValidity;
    },
    set uidValidity(value) {
      state.uidValidity = value;
    },
    add: (source) => {
      const uid = state.messages.length + 1;
      state.messages.push({ uid, source, root: parseEntity(source) });
      return uid;
    },
    close: () =>
      new Promise<void>((resolve) => {
        sockets.forEach((socket) => {
          socket.destroy();
        });
        server.close(() => {
          resolve();
        });
      }),
  };
};
