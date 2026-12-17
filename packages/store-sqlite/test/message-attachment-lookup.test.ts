import { AttachmentIdSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSqliteMessageAttachmentLookup, LOCAL_USER_ID } from '../src';
import { buildMessage, NO_HEADERS, userId } from './support/fixtures';
import { seedAccount } from './support/seed';
import { createTestStore, type TestStore } from './support/test-database';

const attachmentId = (value: string) => AttachmentIdSchema.parse(value);

describe('SqliteMessageAttachmentLookup', () => {
  let store: TestStore;

  beforeEach(() => {
    store = createTestStore();
  });

  afterEach(() => {
    store.database.close();
  });

  it('finds the message carrying an attachment for its owner only', async () => {
    const seeded = await seedAccount(store.repositories);
    await store.repositories.messages.upsert(
      buildMessage({
        mailboxId: seeded.inbox.id,
        attachments: [
          {
            id: attachmentId('att-1'),
            filename: 'zmluva.pdf',
            contentType: 'application/pdf',
            size: 10,
            contentId: null,
            inline: false,
          },
          {
            id: attachmentId('att-2'),
            filename: null,
            contentType: 'image/png',
            size: 4,
            contentId: 'logo',
            inline: true,
          },
        ],
      }),
      NO_HEADERS,
    );
    const lookup = createSqliteMessageAttachmentLookup(store.database);

    expect(await lookup.findByAttachmentId(LOCAL_USER_ID, attachmentId('att-2'))).toMatchObject({
      id: 'msg-1',
      attachments: [{ id: 'att-1' }, { id: 'att-2' }],
    });
    expect(await lookup.findByAttachmentId(LOCAL_USER_ID, attachmentId('att-3'))).toBeNull();
    expect(await lookup.findByAttachmentId(userId('intruder'), attachmentId('att-1'))).toBeNull();
  });

  it('uses the partial attachments index instead of scanning every message body', async () => {
    const lookup = createSqliteMessageAttachmentLookup(store.database);
    const captured: { sql: string; params: unknown[] }[] = [];
    const originalPrepare = store.database.sqlite.prepare.bind(store.database.sqlite);
    const spy = vi.spyOn(store.database.sqlite, 'prepare').mockImplementation((query) => {
      const statement = originalPrepare(query);
      const originalGet = statement.get.bind(statement);
      statement.get = (...params: unknown[]) => {
        captured.push({ sql: query, params });
        return originalGet(...params);
      };
      return statement;
    });

    await lookup.findByAttachmentId(LOCAL_USER_ID, attachmentId('att-1'));
    spy.mockRestore();

    const target = captured.find((entry) => entry.sql.includes('json_each'));
    expect(target).toBeDefined();
    const plan = store.database.sqlite
      .prepare(`EXPLAIN QUERY PLAN ${target?.sql ?? ''}`)
      .all(...(target?.params ?? [])) as { detail: string }[];
    expect(plan.map((row) => row.detail).join(' ')).toContain('messages_user_attachments_idx');
  });
});
