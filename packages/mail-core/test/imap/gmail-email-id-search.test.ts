import { type MailProvider, ProviderError, ValidationError } from '@relay/engine';
import type { MailAccount } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildAccount } from '../support/accounts';
import {
  type GmailImapStub,
  type GmailImapStubOptions,
  startGmailImapStub,
} from '../support/gmail/gmail-imap-stub';
import { ExpungeHarness } from '../support/expunge-harness';
import { createProvider } from '../support/provider-harness';

const ALL_MAIL = '[Gmail]/All Mail';
const ALFA = '1790000000000000001';
const FAKTURA = '1790000000000000002';
const MISSING = '1790000000000000009';

const gmailAccount = (port: number): MailAccount => {
  const user = { email: 'me@gmail.test', login: 'me@gmail.test', password: 'secret' };
  const endpoint = { host: '127.0.0.1', port, secure: false };
  return buildAccount(user, {
    settings: { imap: endpoint, smtp: endpoint, username: user.login },
  });
};

describe('ImapMailProvider.searchEmailIds against a scripted Gmail server', () => {
  let stub: GmailImapStub;
  let provider: MailProvider;

  const start = async (options: GmailImapStubOptions = {}) => {
    stub = await startGmailImapStub(options);
    provider = createProvider(gmailAccount(stub.port), { kind: 'password', password: 'secret' });
  };

  const searches = () => stub.commands.filter((line) => line.includes('UID SEARCH'));

  afterEach(async () => {
    await provider.close();
    await stub.close();
  });

  it('reports only the Gmail message ids still held by the mailbox', async () => {
    await start();

    expect(await provider.searchEmailIds(ALL_MAIL, [ALFA, MISSING])).toEqual([ALFA]);
    expect(await provider.searchEmailIds('[Gmail]/Trash', [ALFA])).toEqual([]);
    expect(searches()[0]).toContain(`X-GM-MSGID ${ALFA}`);
    expect(stub.commands.some((line) => line.includes('NOOP'))).toBe(true);
  });

  it('searches several ids in one command', async () => {
    await start();

    expect(await provider.searchEmailIds(ALL_MAIL, [FAKTURA, ALFA])).toEqual([FAKTURA, ALFA]);
    expect(searches()).toHaveLength(1);
    expect(searches()[0]).toContain('OR');
  });

  it('confirms hits by their fetched id when the server ignores the search term', async () => {
    await start({ ignoreMsgIdSearch: true });

    expect(await provider.searchEmailIds('INBOX', [MISSING, FAKTURA])).toEqual([FAKTURA]);
  });

  it('fails instead of reporting absence when the confirming fetch returns no rows', async () => {
    await start({ dropFetchRows: true });

    await expect(provider.searchEmailIds(ALL_MAIL, [ALFA])).rejects.toThrow(
      /did not confirm every searched message/,
    );
  });

  it('rejects malformed ids before connecting', async () => {
    await start();

    for (const malformed of ['gm-abc', '99999999999999999999']) {
      await expect(provider.searchEmailIds(ALL_MAIL, [malformed])).rejects.toBeInstanceOf(
        ValidationError,
      );
    }
    expect(searches()).toEqual([]);
  });
});

describe('ImapMailProvider.searchEmailIds against GreenMail', () => {
  let harness: ExpungeHarness;

  beforeEach(async () => {
    harness = await ExpungeHarness.create();
  });

  afterEach(async () => {
    await harness.dispose();
  });

  it('refuses a server without X-GM-EXT-1 instead of matching every message', async () => {
    await harness.deliver('<kept@relay.test>');

    const search = harness.provider().searchEmailIds('INBOX', [ALFA]);

    await expect(search).rejects.toBeInstanceOf(ProviderError);
    await expect(search).rejects.toThrow(/cannot search by Gmail message id/);
  });
});
