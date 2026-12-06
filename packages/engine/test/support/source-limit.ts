import type { MailAccount, Message, MessageId } from '@relay/shared/domain';
import { expect } from 'vitest';
import {
  type MessageParser,
  type ParsedMessage,
  ProviderError,
  type SourceFetchLimit,
  type SyncOptions,
} from '../../src';
import { present } from './fixtures';
import type { FakeMailServer } from './mail/fake-mail-server';
import { MemorySyncRetries } from './memory/memory-sync-retries';
import { createTestEngine, type TestEngine, type TestEngineOptions, USER_ID } from './test-engine';

export const SOURCE_LIMIT: SourceFetchLimit = {
  maxSourceBytes: 1_000_000,
  maxBatchBytes: 4_000_000,
};

export const LARGE_BYTES = 3_000_000;

export const largeBody = (lead: string): string => `${lead} ${'x'.repeat(LARGE_BYTES)}`;

export const receiveCapRejection = (): ProviderError =>
  new ProviderError('IMAP literal of 3000000 bytes exceeds the receive cap of 4096 bytes');

export const limitedEngine = (
  sync: Partial<SyncOptions> = {},
  options: TestEngineOptions = {},
): TestEngine => createTestEngine({ ...options, sync: { sourceLimit: SOURCE_LIMIT, ...sync } });

export const syncAccount = (engine: TestEngine, account: MailAccount) =>
  engine.services.sync.syncAccount(USER_ID, account.id);

export const storedBySubject = (engine: TestEngine, subject: string): Message =>
  present([...engine.db.tables.messages.values()].find((message) => message.subject === subject));

export const bodyStateOf = (engine: TestEngine, subject: string): string =>
  storedBySubject(engine, subject).bodyState ?? 'local';

export const isStored = (engine: TestEngine, subject: string): boolean =>
  [...engine.db.tables.messages.values()].some((message) => message.subject === subject);

export const inviteGate = (engine: TestEngine, messageId: MessageId): string | null =>
  engine.db.tables.messageEffects.get(messageId)?.invite ?? null;

export const retryEntries = (engine: TestEngine) =>
  [...engine.db.tables.syncRetries.values()].sort((left, right) => left.uid - right.uid);

export const memoryRetries = (engine: TestEngine): MemorySyncRetries => {
  expect(engine.repositories.syncRetries).toBeInstanceOf(MemorySyncRetries);
  return engine.repositories.syncRetries as MemorySyncRetries;
};

export const inboxState = (engine: TestEngine) => {
  const inbox = present(
    [...engine.db.tables.mailboxes.values()].find((mailbox) => mailbox.path === 'INBOX'),
  );
  return present(engine.db.tables.syncStates.get(inbox.id));
};

export const inboxSelections = (server: FakeMailServer) =>
  server.limits.selections
    .filter((entry) => entry.path === 'INBOX')
    .map((entry) => entry.selection);

export const touchInbox = (server: FakeMailServer): void => {
  const record = server.record('INBOX', 1);
  server.updateFlags('INBOX', 1, { flagged: !record.flags.flagged });
};

export class SourceChunkLog implements MessageParser {
  private readonly events: ('select' | number)[] = [];

  constructor(private readonly inner: MessageParser) {}

  parse(source: Uint8Array): Promise<ParsedMessage> {
    this.events.push(source.byteLength);
    return this.inner.parse(source);
  }

  selected(): void {
    this.events.push('select');
  }

  chunkBytes(): number[] {
    return this.events.reduce<number[]>((chunks, event, index) => {
      if (event === 'select') {
        return chunks;
      }
      if (index === 0 || this.events[index - 1] === 'select') {
        return [...chunks, event];
      }
      return [...chunks.slice(0, -1), (chunks.at(-1) ?? 0) + event];
    }, []);
  }
}
