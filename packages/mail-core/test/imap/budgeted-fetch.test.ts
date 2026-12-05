import { afterEach, describe, expect, it } from 'vitest';
import {
  budgetedFetch,
  FetchBudgetExceededError,
  fetchedBytes,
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
    range: string,
    budgetBytes: number,
    retryOnDisconnect = false,
  ) =>
    opened.withMailbox('INBOX', { operation: 'fetch sources', retryOnDisconnect }, (client) =>
      budgetedFetch(client, range, SOURCE_QUERY, budgetBytes, fetchedBytes),
    );

  it('fails a fetch that returns more bytes than its budget', async () => {
    const scripted = await start({ messages: 20, literalBytes: 900_000, ignorePartial: true });

    const failure = await rejectionOf(
      fetchBatch(scripted.connection, '1:20', 4_000_000 + SOURCE_SLACK_BYTES),
    );

    expect(failure).toBeInstanceOf(FetchBudgetExceededError);
    expect(failure instanceof Error && failure.cause).toBeInstanceOf(ReceiveCapExceededError);
    expect(failure).toMatchObject({ cause: { literalSize: 900_000 } });
    await scripted.server.disconnected();
    expect(scripted.server.bytesSent()).toBeLessThan(8_000_000);
  });

  it('refuses the next literal at its marker once the budget left is smaller', async () => {
    const scripted = await start({ messages: 3, literalBytes: 900_000, ignorePartial: true });

    const failure = await rejectionOf(fetchBatch(scripted.connection, '1:3', 2_000_000));

    expect(failure).toBeInstanceOf(FetchBudgetExceededError);
    expect(failure).toMatchObject({ cause: { literalSize: 900_000, maxSize: 200_000 } });
  });

  it('does not retry a budget failure', async () => {
    const scripted = await start({ messages: 20, literalBytes: 900_000, ignorePartial: true });

    expect(
      await rejectionOf(fetchBatch(scripted.connection, '1:20', 4_000_000 + SOURCE_SLACK_BYTES)),
    ).toBeInstanceOf(FetchBudgetExceededError);

    expect(scripted.server.connections()).toBe(1);
  });

  it('does not retry a budget failure when the read allows reconnecting', async () => {
    const scripted = await start({ messages: 20, literalBytes: 900_000, ignorePartial: true });

    expect(
      await rejectionOf(
        fetchBatch(scripted.connection, '1:20', 4_000_000 + SOURCE_SLACK_BYTES, true),
      ),
    ).toBeInstanceOf(FetchBudgetExceededError);
    expect(scripted.server.connections()).toBe(1);
  });

  it('returns everything under the budget', async () => {
    const scripted = await start({ messages: 3, literalBytes: 100_000, ignorePartial: false });

    const messages = await fetchBatch(scripted.connection, '1:3', 400_000 + SOURCE_SLACK_BYTES);

    expect(messages.map((message) => [message.uid, message.source?.length])).toEqual([
      [1, 100_000],
      [2, 100_000],
      [3, 100_000],
    ]);
  });

  it('refuses a single response larger than the batch budget before buffering it', async () => {
    const scripted = await start({ messages: 1, literalBytes: 20_000_000, ignorePartial: true });

    expect(
      await rejectionOf(fetchBatch(scripted.connection, '1', 1_000_000 + SOURCE_SLACK_BYTES)),
    ).toBeInstanceOf(FetchBudgetExceededError);

    await scripted.server.disconnected();
    expect(scripted.server.bytesSent()).toBeLessThan(4_000_000);
    expect(scripted.server.connections()).toBe(1);
  });
});
