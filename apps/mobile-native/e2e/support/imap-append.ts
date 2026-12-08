import net from 'node:net';
import { testInfra } from '@relay/config/test-infra';
import type { GreenMailUser } from './greenmail-user.ts';

const { greenmail } = testInfra;
const TIMEOUT_MS = 10_000;

interface ImapSession {
  next(match: RegExp): Promise<string>;
  send(line: string): void;
  write(data: string): void;
  close(): void;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface AppendOptions {
  readonly internalDate?: Date;
}

const twoDigits = (value: number): string => String(value).padStart(2, '0');

const imapDateTime = (date: Date): string => {
  const day = twoDigits(date.getUTCDate());
  const month = MONTHS[date.getUTCMonth()] ?? 'Jan';
  const time = [date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds()].map(twoDigits);
  return `"${day}-${month}-${String(date.getUTCFullYear())} ${time.join(':')} +0000"`;
};

const internalDateOf = ({ internalDate }: AppendOptions): string =>
  internalDate === undefined ? '' : ` ${imapDateTime(internalDate)}`;

const quoted = (value: string): string => `"${value.replace(/["\\]/g, '\\$&')}"`;

const openSession = (): ImapSession => {
  const socket = net.connect(greenmail.imapPort, greenmail.host);
  socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error('IMAP timed out')));
  let buffered = '';
  const lines: string[] = [];
  const waiters: (() => void)[] = [];
  socket.on('data', (chunk: Buffer) => {
    const parts = `${buffered}${chunk.toString('utf8')}`.split('\r\n');
    buffered = parts.pop() ?? '';
    lines.push(...parts);
    waiters.splice(0).forEach((wake) => {
      wake();
    });
  });
  const failed = new Promise<never>((_, reject) => {
    socket.on('error', reject);
    socket.on('close', () => {
      reject(new Error('IMAP connection closed'));
    });
  });
  failed.catch(() => undefined);
  const next = async (match: RegExp): Promise<string> => {
    for (;;) {
      const index = lines.findIndex((line) => match.test(line));
      if (index !== -1) {
        return lines.splice(0, index + 1).at(-1) ?? '';
      }
      await Promise.race([new Promise<void>((wake) => waiters.push(wake)), failed]);
    }
  };
  return {
    next,
    send: (line) => socket.write(`${line}\r\n`),
    write: (data) => socket.write(data),
    close: () => socket.destroy(),
  };
};

const command = async (session: ImapSession, tag: string, line: string): Promise<string> => {
  session.send(`${tag} ${line}`);
  return session.next(new RegExp(`^${tag} (?:OK|NO|BAD)`));
};

const expectOk = (reply: string): void => {
  if (/^\S+ OK/.test(reply)) {
    return;
  }
  throw new Error(`IMAP refused: ${reply}`);
};

export const appendToFolder = async (
  user: GreenMailUser,
  folder: string,
  raw: string,
  options: AppendOptions = {},
): Promise<void> => {
  const session = openSession();
  try {
    await session.next(/^\* OK/);
    expectOk(await command(session, 'a1', `LOGIN ${quoted(user.email)} ${quoted(user.password)}`));
    await command(session, 'a2', `CREATE ${quoted(folder)}`);
    const message = Buffer.from(raw, 'utf8');
    session.send(
      `a3 APPEND ${quoted(folder)} (\\Seen)${internalDateOf(options)} {${String(message.length)}}`,
    );
    await session.next(/^\+/);
    session.write(`${raw}\r\n`);
    expectOk(await session.next(/^a3 (?:OK|NO|BAD)/));
    await command(session, 'a4', 'LOGOUT');
  } finally {
    session.close();
  }
};
