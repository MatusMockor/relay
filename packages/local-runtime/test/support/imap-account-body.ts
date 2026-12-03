import type { GreenMailAccount } from './greenmail';

export const imapAccountBody = (mailbox: GreenMailAccount) => ({
  provider: 'imap' as const,
  email: mailbox.email,
  displayName: 'Práca',
  settings: {
    imap: { host: mailbox.host, port: mailbox.imapPort, secure: false },
    smtp: { host: mailbox.host, port: mailbox.smtpPort, secure: false },
    username: mailbox.email,
  },
  password: mailbox.password,
});
