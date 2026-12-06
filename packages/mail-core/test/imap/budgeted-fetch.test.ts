import { afterEach, describe, expect, it } from 'vitest';
import {
  budgetedFetch,
  FetchBudgetExceededError,
  SOURCE_SLACK_BYTES,
} from '../../src/imap/budgeted-fetch';
import type { ImapConnection } from '../../src/imap/imap-connection';
import { ReceiveCapExceededError } from '../../src/imap/receive-cap';
import { fullMessageQuery } from '../../src/imap/raw-message';
import {
  type OverReturningImapServer,
  type OverReturningOptions,
  startOverReturningImapServer,
} from '../support/over-returning-imap-server';
import { rejectionOf } from '../support/rejection';
import { scriptedConnection } from '../support/scripted-provider';

const SOURCE_QUERY = fullMessageQuery({ maxSourceBytes: 1_000_000 });
const uidsUpTo = (count: number) => Array.from({ length: count }, (_, index) => index + 1);

describe('budgetedFetch against a server that returns more than it should', () => {
  let server: OverReturningImapServer | undefined;
  let connection: ImapConnection | undefined;

  afterEach(async () => {
    await connection?.close();
    await server?.close();
  });

  const start = async (options: OverReturningOptions) => {
    const started = await startOverReturningImapServer(options);
    const opened = scriptedConnection(started.port);
    server = started;
    connection = opened;
    return { server: started, connection: opened };
  };

  const fetchBatch = (
    opened: ImapConnection,
    count: number,
    budgetBytes: number,
    retryOnDisconnect = false,
  ) =>
    opened.withMailbox('INBOX', { operation: 'fetch sources', retryOnDisconnect }, (client) =>
      budgetedFetch(client, uidsUpTo(count), SOURCE_QUERY, budgetBytes),
    );

  it('fails a fetch that returns more bytes than its budget', async () => {
    const scripted = await start({ messages: 20, literalBytes: 900_000, ignorePartial: true });

    const failure = await rejectionOf(
      fetchBatch(scripted.connection, 20, 4_000_000 + SOURCE_SLACK_BYTES),
    );

    expect(failure).toBeInstanceOf(FetchBudgetExceededError);
    expect(failure instanceof Error && failure.cause).toBeInstanceOf(ReceiveCapExceededError);
    expect(failure).toMatchObject({ cause: { literalSize: 900_000 } });
    await scripted.server.disconnected();
    expect(scripted.server.bytesSent()).toBeLessThan(8_000_000);
  });

  it('refuses the next literal at its marker once the budget left is smaller', async () => {
    const scripted = await start({ messages: 3, literalBytes: 900_000, ignorePartial: true });

    const failure = await rejectionOf(fetchBatch(scripted.connection, 3, 2_000_000));

    expect(failure).toBeInstanceOf(FetchBudgetExceededError);
    expect(failure).toMatchObject({ cause: { literalSize: 900_000 } });
    const cap = failure instanceof Error ? failure.cause : null;
    const maxSize = cap instanceof ReceiveCapExceededError ? cap.maxSize : 0;
    expect(maxSize).toBeLessThanOrEqual(200_000);
    expect(maxSize).toBeGreaterThan(198_000);
  });

  it('does not retry a budget failure', async () => {
    const scripted = await start({ messages: 20, literalBytes: 900_000, ignorePartial: true });

    expect(
      await rejectionOf(fetchBatch(scripted.connection, 20, 4_000_000 + SOURCE_SLACK_BYTES)),
    ).toBeInstanceOf(FetchBudgetExceededError);

    expect(scripted.server.connections()).toBe(1);
  });

  it('does not retry a budget failure when the read allows reconnecting', async () => {
    const scripted = await start({ messages: 20, literalBytes: 900_000, ignorePartial: true });

    expect(
      await rejectionOf(fetchBatch(scripted.connection, 20, 4_000_000 + SOURCE_SLACK_BYTES, true)),
    ).toBeInstanceOf(FetchBudgetExceededError);
    expect(scripted.server.connections()).toBe(1);
  });

  it('returns everything under the budget', async () => {
    const scripted = await start({ messages: 3, literalBytes: 100_000, ignorePartial: false });

    const messages = await fetchBatch(scripted.connection, 3, 400_000 + SOURCE_SLACK_BYTES);

    expect(messages.map((message) => [message.uid, message.source?.length])).toEqual([
      [1, 100_000],
      [2, 100_000],
      [3, 100_000],
    ]);
  });

  it('refuses a single response larger than the batch budget before buffering it', async () => {
    const scripted = await start({ messages: 1, literalBytes: 20_000_000, ignorePartial: true });

    expect(
      await rejectionOf(fetchBatch(scripted.connection, 1, 1_000_000 + SOURCE_SLACK_BYTES)),
    ).toBeInstanceOf(FetchBudgetExceededError);

    await scripted.server.disconnected();
    expect(scripted.server.bytesSent()).toBeLessThan(4_000_000);
    expect(scripted.server.connections()).toBe(1);
  });

  it('keeps one row per requested UID and drops duplicates and strangers', async () => {
    const scripted = await start({
      messages: 3,
      literalBytes: 1_000,
      ignorePartial: false,
      repeatRows: 2,
      strayRowUid: 9,
    });

    const messages = await fetchBatch(scripted.connection, 3, 400_000);

    expect(messages.map((message) => message.uid)).toEqual([1, 2, 3]);
  });

  it('charges a minimum cost for every row it receives', async () => {
    const scripted = await start({
      messages: 1,
      literalBytes: 10,
      ignorePartial: false,
      repeatRows: 300,
    });

    expect(await rejectionOf(fetchBatch(scripted.connection, 1, 262_144))).toBeInstanceOf(
      FetchBudgetExceededError,
    );
  });
});
