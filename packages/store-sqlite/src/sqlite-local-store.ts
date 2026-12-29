import type {
  AttachmentReferenceRepository,
  ChatRepositories,
  HistoryBackfillRepository,
  MessageAttachmentLookup,
  MessageBodyRepairRepository,
  MessageBodyStore,
  MessageUidLookup,
  Repositories,
  UnitOfWork,
} from '@relay/engine';
import { createSqliteChatRepositories } from './create-sqlite-chat-repositories';
import {
  createSqliteAttachmentReferences,
  createSqliteHistoryBackfills,
  createSqliteMessageAttachmentLookup,
  createSqliteMessageBodies,
  createSqliteMessageBodyRepairs,
  createSqliteMessageUids,
  createSqliteRepositories,
} from './create-sqlite-repositories';
import type { SqliteDatabase } from './database/sqlite-database';
import { SqliteUnitOfWork } from './sqlite-unit-of-work';

export interface SqliteLocalStore {
  readonly repositories: Repositories;
  readonly unitOfWork: UnitOfWork;
  readonly messageAttachmentLookup: MessageAttachmentLookup;
  readonly messageBodyRepairs: MessageBodyRepairRepository;
  readonly historyBackfills: HistoryBackfillRepository;
  readonly messageUids: MessageUidLookup;
  readonly messageBodies: MessageBodyStore;
  readonly attachmentReferences: AttachmentReferenceRepository;
  readonly chat: ChatRepositories;
  close(): void;
}

export const createSqliteLocalStore = (database: SqliteDatabase): SqliteLocalStore => ({
  repositories: createSqliteRepositories(database),
  unitOfWork: new SqliteUnitOfWork(database),
  messageAttachmentLookup: createSqliteMessageAttachmentLookup(database),
  messageBodyRepairs: createSqliteMessageBodyRepairs(database),
  historyBackfills: createSqliteHistoryBackfills(database),
  messageUids: createSqliteMessageUids(database),
  messageBodies: createSqliteMessageBodies(database),
  attachmentReferences: createSqliteAttachmentReferences(database),
  chat: createSqliteChatRepositories(database),
  close: () => {
    database.close();
  },
});
