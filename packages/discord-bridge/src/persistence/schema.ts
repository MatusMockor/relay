import type {
  LaunchChoice,
  LaunchOutcome,
  SourceContainer,
  SourceKind,
  SourceMessage,
} from '@relay/agent-launch';
import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const launchRecords = sqliteTable(
  'launch_records',
  {
    requestKey: text('request_key').primaryKey(),
    sourceFingerprint: text('source_fingerprint').notNull().default(''),
    container: text('container', { mode: 'json' }).$type<SourceContainer>().notNull(),
    choice: text('choice', { mode: 'json' }).$type<LaunchChoice>().notNull(),
    remember: integer('remember', { mode: 'boolean' }).notNull().default(false),
    outcome: text('outcome', { mode: 'json' }).$type<LaunchOutcome>().notNull(),
    isFollowUpPending: integer('follow_up_pending', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('launch_records_source_fingerprint_idx').on(table.sourceFingerprint)],
);

export const launchDetails = sqliteTable('launch_details', {
  requestKey: text('request_key').primaryKey(),
  excerpt: text('excerpt'),
  projectTitle: text('project_title').notNull(),
  modelLabel: text('model_label').notNull(),
});

export const containerPreferences = sqliteTable(
  'container_preferences',
  {
    kind: text('kind').$type<SourceKind>().notNull(),
    containerId: text('container_id').notNull(),
    choice: text('choice', { mode: 'json' }).$type<LaunchChoice>().notNull(),
    chosenAtMs: integer('chosen_at_ms').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.kind, table.containerId] })],
);

export const lastUsedChoice = sqliteTable('last_used_choice', {
  id: integer('id').primaryKey(),
  choice: text('choice', { mode: 'json' }).$type<LaunchChoice>().notNull(),
  chosenAtMs: integer('chosen_at_ms').notNull().default(0),
});

export const defaultModel = sqliteTable('default_model', {
  id: integer('id').primaryKey(),
  instanceId: text('instance_id').notNull(),
  driverKind: text('driver_kind'),
  model: text('model').notNull(),
});

export const archivedMessages = sqliteTable(
  'archived_messages',
  {
    kind: text('kind').$type<SourceKind>().notNull(),
    containerId: text('container_id').notNull(),
    messageId: text('message_id').notNull(),
    container: text('container', { mode: 'json' }).$type<SourceContainer>().notNull(),
    message: text('message', { mode: 'json' }).$type<SourceMessage>().notNull(),
    searchText: text('search_text').notNull(),
    sentAtMs: integer('sent_at_ms').notNull(),
    archivedAt: text('archived_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.kind, table.containerId, table.messageId] }),
    index('archived_messages_sent_at_idx').on(table.sentAtMs),
  ],
);

export const identifyWindows = sqliteTable('identify_windows', {
  applicationId: text('application_id').primaryKey(),
  startedAtMs: integer('started_at_ms').notNull(),
  used: integer('used').notNull(),
});
