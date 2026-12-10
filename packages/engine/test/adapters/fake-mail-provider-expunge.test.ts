import { describe, expect, it } from 'vitest';
import {
  ExpungeUnsupportedError,
  ProviderError,
  UidValidityChangedError,
  ValidationError,
} from '../../src';
import { deliverMail, messageHeader, standardServer } from '../support/fixtures';
import { FakeMailProvider } from '../support/mail/fake-mail-provider';
import type { FakeMailServer } from '../support/mail/fake-mail-server';

const connectedProvider = async (server: FakeMailServer): Promise<FakeMailProvider> => {
  const provider = new FakeMailProvider(server, { kind: 'password', password: server.password });
  await provider.connect();
  return provider;
};

const gmailServer = (): FakeMailServer => {
  const server = standardServer({ gmail: true });
  server.addMailbox('Junk', 'spam');
  return server;
};

describe('FakeMailProvider expunge', () => {
  it('expunges verified targets and reports absent and mismatched UIDs', async () => {
    const server = standardServer();
    const first = deliverMail(server, 'Trash', { id: 'first' });
    const second = deliverMail(server, 'Trash', { id: 'second' });
    const provider = await connectedProvider(server);

    const result = await provider.expunge('Trash', {
      uidValidity: 1,
      targets: [
        { uid: first, messageId: messageHeader('first'), emailId: null },
        { uid: second, messageId: messageHeader('first'), emailId: null },
        { uid: 99, messageId: messageHeader('gone'), emailId: null },
      ],
    });

    expect(result).toEqual({
      expunged: [first],
      absent: [99],
      mismatched: [second],
      remaining: [],
    });
    expect([...server.mailbox('Trash').messages.keys()]).toEqual([second]);
  });

  it('rejects an invalid request like the IMAP adapter, even with no targets', async () => {
    const provider = await connectedProvider(standardServer());

    await expect(provider.expunge('Trash', { uidValidity: 0, targets: [] })).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it('refuses without UIDPLUS and on a changed UIDVALIDITY', async () => {
    const server = standardServer({ uidplus: false });
    const uid = deliverMail(server, 'Trash', { id: 'kept' });
    const provider = await connectedProvider(server);
    const targets = [{ uid, messageId: messageHeader('kept'), emailId: null }];

    await expect(provider.expunge('Trash', { uidValidity: 1, targets })).rejects.toBeInstanceOf(
      ExpungeUnsupportedError,
    );
    const modern = standardServer();
    deliverMail(modern, 'Trash', { id: 'kept' });
    const second = await connectedProvider(modern);
    await expect(second.expunge('Trash', { uidValidity: 2, targets })).rejects.toBeInstanceOf(
      UidValidityChangedError,
    );
    expect(server.mailbox('Trash').messages.size).toBe(1);
  });

  it('refuses when UIDVALIDITY changes while the expunge waits', async () => {
    const server = standardServer();
    const uid = deliverMail(server, 'Trash', { id: 'kept' });
    server.expunges.beforeExpunge = () => {
      server.resetUidValidity('Trash');
      return Promise.resolve();
    };
    const provider = await connectedProvider(server);

    await expect(
      provider.expunge('Trash', {
        uidValidity: 1,
        targets: [{ uid, messageId: messageHeader('kept'), emailId: null }],
      }),
    ).rejects.toBeInstanceOf(UidValidityChangedError);
    expect(server.mailbox('Trash').messages.size).toBe(1);
  });

  it('forgets a Gmail message expunged from Trash unless it is configured to survive', async () => {
    const server = gmailServer();
    const gone = deliverMail(server, 'Trash', { id: 'gone', emailId: '101' });
    const kept = deliverMail(server, 'Trash', { id: 'kept', emailId: '102' });
    server.expunges.survivors.add('102');
    const provider = await connectedProvider(server);

    await provider.expunge('Trash', {
      uidValidity: 1,
      targets: [
        { uid: gone, messageId: null, emailId: '101' },
        { uid: kept, messageId: null, emailId: '102' },
      ],
    });

    expect(await provider.searchEmailIds('Archive', ['101', '102'])).toEqual(['102']);
    expect(await provider.searchEmailIds('Trash', ['101', '102'])).toEqual([]);
    expect(server.gmailMessages.has('101')).toBe(false);
  });

  it('fails a Gmail id search on a plain server or when told to', async () => {
    const plain = await connectedProvider(standardServer());
    await expect(plain.searchEmailIds('INBOX', ['101'])).rejects.toBeInstanceOf(ProviderError);

    const server = gmailServer();
    server.expunges.failEmailIdSearchIn = 'Junk';
    const provider = await connectedProvider(server);
    await expect(provider.searchEmailIds('Junk', ['101'])).rejects.toBeInstanceOf(ProviderError);
    expect(server.expunges.emailIdSearches).toEqual([{ path: 'Junk', emailIds: ['101'] }]);
  });
});
