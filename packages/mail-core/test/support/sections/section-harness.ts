import type { MailProvider } from '@relay/engine';
import { buildAccount } from '../accounts';
import { createProvider } from '../provider-harness';
import { type SectionImapStub, startSectionImapStub } from './section-imap-stub';

export interface SectionHarness {
  readonly stub: SectionImapStub;
  readonly provider: MailProvider;
  close(): Promise<void>;
}

export const startSectionHarness = async (): Promise<SectionHarness> => {
  const stub = await startSectionImapStub();
  const user = { email: 'me@sections.test', login: 'me@sections.test', password: 'secret' };
  const endpoint = { host: '127.0.0.1', port: stub.port, secure: false };
  const account = buildAccount(user, {
    settings: { imap: endpoint, smtp: endpoint, username: user.login },
  });
  const provider = createProvider(account, { kind: 'password', password: 'secret' });
  return {
    stub,
    provider,
    close: async () => {
      await provider.close();
      await stub.close();
    },
  };
};
