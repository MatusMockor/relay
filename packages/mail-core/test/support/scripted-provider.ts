import type { GreenMailUser } from '@relay/config/test-infra';
import type { MailAccount } from '@relay/shared/domain';
import type { ImapFlow } from 'imapflow';
import {
  CredentialsMailAuthResolver,
  DefaultMailProviderFactory,
  ImapClientFactory,
  ImapMailProvider,
  type ImapResponseLimits,
  receiveCapOf,
} from '../../src';
import type { ImapClientOverrides } from '../../src/imap/imap-client-factory';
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

const scriptedSettings = (port: number, limits?: ImapResponseLimits) => ({
  endpoint: scriptedEndpoint(port),
  allowPlaintext: true,
  auth: new CredentialsMailAuthResolver(
    scriptedAccount(port),
    passwordCredentials(SCRIPTED_USER),
    createTokenProvider(),
  ),
  ...(limits === undefined ? {} : { limits }),
});

export const scriptedConnection = (port: number): ImapConnection =>
  new ImapConnection(new ImapClientFactory(scriptedSettings(port)));

class PreparingClientFactory extends ImapClientFactory {
  constructor(
    port: number,
    limits: ImapResponseLimits,
    private readonly prepare: (client: ImapFlow) => void,
  ) {
    super(scriptedSettings(port, limits));
  }

  override async create(overrides?: ImapClientOverrides): Promise<ImapFlow> {
    const client = await super.create(overrides);
    this.prepare(client);
    return client;
  }
}

export const recordingScriptedProvider = (
  port: number,
  limits: ImapResponseLimits,
  requested: string[][],
) =>
  new ImapMailProvider(
    new PreparingClientFactory(port, limits, (client) => {
      const fetchOne = client.fetchOne.bind(client);
      client.fetchOne = (range, query, options) => {
        const parts = (query.bodyParts ?? []).map((part) =>
          typeof part === 'string' ? part : part.key,
        );
        requested.push(...(parts.length === 0 ? [] : [parts]));
        return fetchOne(range, query, options);
      };
    }),
    {},
    receiveCapOf(limits),
  );
