import type { GreenMailUser } from '@relay/config/test-infra';
import type { MailAccount } from '@relay/shared/domain';
import {
  CredentialsMailAuthResolver,
  DefaultMailProviderFactory,
  ImapClientFactory,
  type ImapResponseLimits,
} from '../../src';
import { ImapConnection } from '../../src/imap/imap-connection';
import { buildAccount, passwordCredentials } from './accounts';
import { greenmailSmtp } from './greenmail';
import { createTokenProvider } from './provider-harness';

const SCRIPTED_USER: GreenMailUser = {
  email: 'scripted@relay.test',
  login: 'scripted@relay.test',
  password: 'scripted-secret',
};

const scriptedEndpoint = (port: number) => ({ host: '127.0.0.1', port, secure: false });

const scriptedAccount = (port: number): MailAccount =>
  buildAccount(SCRIPTED_USER, {
    settings: { imap: scriptedEndpoint(port), smtp: greenmailSmtp, username: SCRIPTED_USER.login },
  });

export const scriptedProvider = (port: number, imapLimits?: ImapResponseLimits) =>
  new DefaultMailProviderFactory({
    tokens: createTokenProvider(),
    allowPlaintext: true,
    ...(imapLimits === undefined ? {} : { imapLimits }),
  }).create(scriptedAccount(port), passwordCredentials(SCRIPTED_USER));

export const scriptedConnection = (port: number): ImapConnection =>
  new ImapConnection(
    new ImapClientFactory({
      endpoint: scriptedEndpoint(port),
      allowPlaintext: true,
      auth: new CredentialsMailAuthResolver(
        scriptedAccount(port),
        passwordCredentials(SCRIPTED_USER),
        createTokenProvider(),
      ),
    }),
  );
