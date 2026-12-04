export type StartTlsProtocol = 'smtp' | 'imap';

export interface Session {
  readonly secure: boolean;
  readonly acceptsCredentials: boolean;
  reply(lines: readonly string[]): void;
  upgrade(): void;
  quit(lines: readonly string[]): void;
  expectContinuation(lines: readonly string[], count: number): void;
}

export type Dialect = (line: string, session: Session) => void;

const smtp: Dialect = (line, session) => {
  const verb = line.split(' ')[0]?.toUpperCase() ?? '';
  if (verb === 'EHLO' || verb === 'HELO') {
    const extensions = session.secure ? ['250-AUTH PLAIN LOGIN'] : ['250-STARTTLS'];
    session.reply(['250-localhost', ...extensions, '250 8BITMIME']);
    return;
  }
  if (verb === 'STARTTLS' && !session.secure) {
    session.reply(['220 Ready to start TLS']);
    session.upgrade();
    return;
  }
  const authReply = session.acceptsCredentials
    ? '235 Authentication successful'
    : '535 5.7.8 Authentication credentials invalid';
  if (/^AUTH LOGIN$/i.test(line)) {
    session.reply(['334 VXNlcm5hbWU6']);
    session.expectContinuation(['334 UGFzc3dvcmQ6', authReply], 2);
    return;
  }
  if (/^AUTH PLAIN/i.test(line)) {
    session.reply([authReply]);
    return;
  }
  const simple: Readonly<Record<string, string>> = { NOOP: '250 OK', RSET: '250 OK' };
  if (verb === 'QUIT') {
    session.quit(['221 Bye']);
    return;
  }
  session.reply([simple[verb] ?? '502 Command not implemented']);
};

const imap: Dialect = (line, session) => {
  const [tag = '*', verb = ''] = line.split(' ');
  const command = verb.toUpperCase();
  if (command === 'CAPABILITY') {
    const extra = session.secure ? 'AUTH=PLAIN' : 'STARTTLS LOGINDISABLED';
    session.reply([`* CAPABILITY IMAP4rev1 ${extra}`, `${tag} OK CAPABILITY completed`]);
    return;
  }
  if (command === 'STARTTLS' && !session.secure) {
    session.reply([`${tag} OK Begin TLS negotiation now`]);
    session.upgrade();
    return;
  }
  if (command === 'LOGOUT') {
    session.quit(['* BYE Logging out', `${tag} OK LOGOUT completed`]);
    return;
  }
  const loginReply = session.acceptsCredentials
    ? `${tag} OK ${command} completed`
    : `${tag} NO [AUTHENTICATIONFAILED] Invalid credentials`;
  if (command === 'AUTHENTICATE') {
    session.reply(['+ ']);
    session.expectContinuation([loginReply], 1);
    return;
  }
  if (command === 'LOGIN') {
    session.reply([loginReply]);
    return;
  }
  session.reply([command === 'NOOP' ? `${tag} OK NOOP completed` : `${tag} BAD Unknown command`]);
};

export const GREETINGS: Readonly<Record<StartTlsProtocol, string>> = {
  smtp: '220 localhost ESMTP relay STARTTLS test server',
  imap: '* OK [CAPABILITY IMAP4rev1 STARTTLS LOGINDISABLED] relay STARTTLS test server ready',
};

export const DIALECTS: Readonly<Record<StartTlsProtocol, Dialect>> = { smtp, imap };
