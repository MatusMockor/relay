import { ExpungeUnsupportedError, ProviderError, UidValidityChangedError } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { rejectedByServer } from '../support/command-tap';
import { ExpungeHarness } from '../support/expunge-harness';

const target = (uid: number, messageId: string | null, emailId: string | null = null) => ({
  uid,
  messageId,
  emailId,
});

describe('ImapMailProvider.expunge against GreenMail', () => {
  let harness: ExpungeHarness;
  let uidValidity: number;
  let bystander: number;
  let doomed: number;
  let preflagged: number;
  let lookalike: number;

  beforeEach(async () => {
    harness = await ExpungeHarness.create();
    bystander = await harness.deliver('<bystander@relay.test>', ['\\Deleted']);
    doomed = await harness.deliver('<doomed@relay.test>');
    preflagged = await harness.deliver('<preflagged@relay.test>', ['\\Deleted']);
    lookalike = await harness.deliver('<lookalike@relay.test>');
    uidValidity = await harness.uidValidity();
  });

  afterEach(async () => {
    await harness.dispose();
  });

  it('expunges only verified targets by UID and keeps a deleted bystander', async () => {
    const result = await harness.provider().expunge('INBOX', {
      uidValidity,
      targets: [
        target(doomed, '<doomed@relay.test>'),
        target(preflagged, '<preflagged@relay.test>'),
        target(lookalike, '<doomed@relay.test>'),
        target(9_999, '<gone@relay.test>'),
      ],
    });

    expect(result).toEqual({
      expunged: [doomed, preflagged],
      absent: [9_999],
      mismatched: [lookalike],
      remaining: [],
    });
    expect(await harness.inbox()).toEqual([
      { uid: bystander, deleted: true },
      { uid: lookalike, deleted: false },
    ]);
    expect(harness.sent('UID EXPUNGE')).toBe(1);
    expect(harness.sent('EXPUNGE')).toBe(0);
  });

  it('fails closed for a target without a verifiable identity', async () => {
    const result = await harness.provider().expunge('INBOX', {
      uidValidity,
      targets: [target(doomed, null), target(lookalike, null, '1790000000000000001')],
    });

    expect(result).toEqual({
      expunged: [],
      absent: [],
      mismatched: [doomed, lookalike],
      remaining: [],
    });
    expect(harness.sent('UID STORE')).toBe(0);
    expect(harness.sent('UID EXPUNGE')).toBe(0);
  });

  it('refuses a server without UIDPLUS before flagging anything', async () => {
    const provider = harness.provider({ hidden: ['UIDPLUS'] });

    const expunge = provider.expunge('INBOX', {
      uidValidity,
      targets: [target(doomed, '<doomed@relay.test>')],
    });

    await expect(expunge).rejects.toBeInstanceOf(ExpungeUnsupportedError);
    expect(harness.sent('UID STORE')).toBe(0);
    expect(harness.sent('EXPUNGE')).toBe(0);
    expect(await harness.inbox()).toContainEqual({ uid: doomed, deleted: false });
  });

  it('expunges by UID on a rev2-only server that folds UIDPLUS into the base', async () => {
    const provider = harness.provider({
      hidden: ['UIDPLUS', 'IMAP4rev1'],
      prepare: (client) => {
        const connect = client.connect.bind(client);
        client.connect = async () => {
          await connect();
          client.capabilities.set('IMAP4rev2', true);
        };
      },
    });

    const result = await provider.expunge('INBOX', {
      uidValidity,
      targets: [target(doomed, '<doomed@relay.test>')],
    });

    expect(result.expunged).toEqual([doomed]);
    expect(harness.sent('UID EXPUNGE')).toBe(1);
    expect(harness.sent('EXPUNGE')).toBe(0);
    expect(await harness.inbox()).toContainEqual({ uid: bystander, deleted: true });
  });

  it('never falls back to a plain EXPUNGE when UIDPLUS disappears after the check', async () => {
    const provider = harness.provider({
      prepare: (client) => {
        const search = client.search.bind(client);
        client.search = async (...args: Parameters<typeof search>) => {
          client.capabilities.delete('UIDPLUS');
          return search(...args);
        };
      },
    });

    const result = await provider.expunge('INBOX', {
      uidValidity,
      targets: [target(doomed, '<doomed@relay.test>')],
    });

    expect(result.expunged).toEqual([doomed]);
    expect(harness.sent('UID EXPUNGE')).toBe(1);
    expect(harness.sent('EXPUNGE')).toBe(0);
    expect(await harness.inbox()).toContainEqual({ uid: bystander, deleted: true });
  });

  it('rejects a changed UIDVALIDITY before touching any message', async () => {
    const expunge = harness.provider().expunge('INBOX', {
      uidValidity: uidValidity + 1,
      targets: [target(doomed, '<doomed@relay.test>')],
    });

    await expect(expunge).rejects.toBeInstanceOf(UidValidityChangedError);
    expect(harness.sent('UID STORE')).toBe(0);
    expect(await harness.inbox()).toHaveLength(4);
  });

  it('stops before the STORE when UIDVALIDITY changes after the identity fetch', async () => {
    const provider = harness.provider({
      prepare: (client) => {
        const fetchAll = client.fetchAll.bind(client);
        client.fetchAll = async (...args: Parameters<typeof fetchAll>) => {
          const rows = await fetchAll(...args);
          if (client.mailbox !== false) {
            client.mailbox.uidValidity += 1n;
          }
          return rows;
        };
      },
    });

    const expunge = provider.expunge('INBOX', {
      uidValidity,
      targets: [target(doomed, '<doomed@relay.test>')],
    });

    await expect(expunge).rejects.toBeInstanceOf(UidValidityChangedError);
    expect(harness.sent('UID STORE')).toBe(0);
    expect(harness.sent('UID EXPUNGE')).toBe(0);
  });

  it('keeps every message when the server rejects the STORE', async () => {
    const provider = harness.provider({
      fault: (command) => (command === 'UID STORE' ? rejectedByServer() : null),
    });

    const expunge = provider.expunge('INBOX', {
      uidValidity,
      targets: [target(doomed, '<doomed@relay.test>')],
    });

    await expect(expunge).rejects.toThrow(/store flags was rejected/);
    expect(harness.sent('UID EXPUNGE')).toBe(0);
    expect(await harness.inbox()).toContainEqual({ uid: doomed, deleted: false });
  });

  it('clears only its own flags when the server rejects UID EXPUNGE', async () => {
    const provider = harness.provider({
      fault: (command) => (command === 'UID EXPUNGE' ? rejectedByServer() : null),
    });

    const expunge = provider.expunge('INBOX', {
      uidValidity,
      targets: [
        target(doomed, '<doomed@relay.test>'),
        target(preflagged, '<preflagged@relay.test>'),
      ],
    });

    await expect(expunge).rejects.toThrow(/UID EXPUNGE was rejected/);
    expect(await harness.inbox()).toEqual([
      { uid: bystander, deleted: true },
      { uid: doomed, deleted: false },
      { uid: preflagged, deleted: true },
      { uid: lookalike, deleted: false },
    ]);
    expect(harness.sent('EXPUNGE')).toBe(0);
  });

  it('does not retry the expunge after the connection drops following the STORE', async () => {
    const provider = harness.provider({
      fault: (command, client) => {
        if (command !== 'UID EXPUNGE') {
          return null;
        }
        client.close();
        return new Error('Connection closed');
      },
    });

    const expunge = provider.expunge('INBOX', {
      uidValidity,
      targets: [target(doomed, '<doomed@relay.test>')],
    });

    await expect(expunge).rejects.toBeInstanceOf(ProviderError);
    expect(harness.sent('UID EXPUNGE')).toBe(1);
    expect(harness.sent('EXPUNGE')).toBe(0);
    expect((await harness.inbox()).map((row) => row.uid)).toEqual([
      bystander,
      doomed,
      preflagged,
      lookalike,
    ]);
  });
});
