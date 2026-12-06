import type {
  AppendResult,
  AttachmentChunkSink,
  AttachmentPartRead,
  AttachmentPartRequest,
  Disposer,
  FlagMutation,
  LabelMutation,
  LimitedFetch,
  MailboxChange,
  MailProvider,
  MoveResult,
  RawMessage,
  RawMessageReadOptions,
  RelatedSearchOptions,
  RemoteAttachmentParts,
  RemoteBodyText,
  RemoteBodyTextOptions,
  RemoteEmailId,
  RemoteFlagChange,
  RemoteMailbox,
  RemoteMailboxStatus,
  RemoteMessageSummary,
  RemoteSelection,
  RemoteSyncCursor,
  RemoteTextSearch,
  RemoteTextSearchResult,
  RemoteThreadHeaders,
  SourceFetchLimit,
  UidListOptions,
} from '@relay/engine';
import type { MessageFlags } from '@relay/shared/domain';
import { fetchAttachmentParts, type PartReadExpectation } from './attachment-part-list';
import { readAttachmentPart } from './attachment-part-read';
import { fetchEmailIds } from './fetch-email-ids';
import { fetchFlagChanges } from './fetch-flag-changes';
import { fetchSince } from './fetch-since';
import { fetchSummaries } from './fetch-summaries';
import { fetchThreadHeaders } from './fetch-thread-headers';
import { fetchUids } from './fetch-uids';
import { fetchWithinLimit } from './fetch-within-limit';
import { DEFAULT_IDLE_OPTIONS, IdleWatcher, type IdleWatcherOptions } from './idle-watcher';
import { createMailbox } from './create-mailbox';
import { deleteMailbox } from './delete-mailbox';
import { setLabels } from './gmail-label-writes';
import type { ImapClientFactory } from './imap-client-factory';
import { ImapConnection } from './imap-connection';
import { listMailboxes } from './list-mailboxes';
import { mailboxStatus } from './mailbox-status';
import { renameMailbox } from './rename-mailbox';
import { fetchBodyText } from './body-text-reads';
import { type CalendarReadExpectation, readCalendarParts } from './calendar-part-reads';
import { fetchMessage, listUids } from './message-reads';
import { purgeKeyword, storeKeywords } from './keyword-writes';
import { type ReceiveCap, UNCAPPED_RECEIVE } from './receive-cap-strategy';
import { appendMessage, moveMessages, setFlags } from './message-writes';
import { searchRelated } from './search-related';
import { searchText } from './search-text';
import { requireBatchSize } from './uid-batches';

export interface ImapMailProviderOptions {
  readonly fetchBatchSize?: number;
  readonly headerBatchSize?: number;
  readonly idle?: IdleWatcherOptions;
}

const DEFAULT_FETCH_BATCH_SIZE = 50;
const DEFAULT_HEADER_BATCH_SIZE = 500;

export class ImapMailProvider implements MailProvider {
  private readonly connection: ImapConnection;
  private readonly watchers = new Set<IdleWatcher>();
  private readonly fetchBatchSize: number;
  private readonly headerBatchSize: number;

  constructor(
    private readonly factory: ImapClientFactory,
    private readonly options: ImapMailProviderOptions = {},
    private readonly receiveCap: ReceiveCap = UNCAPPED_RECEIVE,
  ) {
    this.connection = new ImapConnection(factory);
    this.fetchBatchSize = requireBatchSize(options.fetchBatchSize ?? DEFAULT_FETCH_BATCH_SIZE);
    this.headerBatchSize = requireBatchSize(options.headerBatchSize ?? DEFAULT_HEADER_BATCH_SIZE);
  }

  async connect(): Promise<void> {
    await this.connection.run({ operation: 'connect', retryOnDisconnect: true }, () =>
      Promise.resolve(),
    );
  }

  listMailboxes(): Promise<RemoteMailbox[]> {
    return listMailboxes(this.connection);
  }

  createMailbox(name: string, parentPath?: string): Promise<RemoteMailbox> {
    return createMailbox(this.connection, name, parentPath);
  }

  renameMailbox(path: string, newPath: string): Promise<RemoteMailbox> {
    return renameMailbox(this.connection, path, newPath);
  }

  deleteMailbox(path: string): Promise<void> {
    return deleteMailbox(this.connection, path);
  }

  status(mailboxPath: string): Promise<RemoteMailboxStatus> {
    return mailboxStatus(this.connection, mailboxPath);
  }

  fetchSince(mailboxPath: string, cursor: RemoteSyncCursor | null): AsyncIterable<RawMessage> {
    return fetchSince(this.connection, mailboxPath, cursor, this.fetchBatchSize);
  }

  fetchUids(
    mailboxPath: string,
    uidValidity: number,
    uids: readonly number[],
  ): AsyncIterable<RawMessage> {
    return fetchUids(this.connection, mailboxPath, uidValidity, uids, this.fetchBatchSize);
  }

  fetchWithinLimit(
    mailboxPath: string,
    selection: RemoteSelection,
    limit: SourceFetchLimit,
  ): AsyncIterable<LimitedFetch> {
    return fetchWithinLimit(this.connection, mailboxPath, selection, limit, this.fetchBatchSize);
  }

  fetchThreadHeaders(
    mailboxPath: string,
    uidValidity: number,
    uids: readonly number[],
  ): Promise<RemoteThreadHeaders[]> {
    return fetchThreadHeaders(
      this.connection,
      mailboxPath,
      uidValidity,
      uids,
      this.headerBatchSize,
    );
  }

  fetchSummaries(
    mailboxPath: string,
    uidValidity: number,
    uids: readonly number[],
  ): Promise<RemoteMessageSummary[]> {
    return fetchSummaries(this.connection, mailboxPath, uidValidity, uids);
  }

  fetchEmailIds(
    mailboxPath: string,
    uidValidity: number,
    uids: readonly number[],
  ): Promise<RemoteEmailId[]> {
    return fetchEmailIds(this.connection, mailboxPath, uidValidity, uids);
  }

  async *fetchFlagChanges(
    mailboxPath: string,
    sinceModseq: string,
    uids?: readonly number[],
  ): AsyncIterable<RemoteFlagChange> {
    yield* await fetchFlagChanges(this.connection, mailboxPath, sinceModseq, uids);
  }

  listUids(mailboxPath: string, options?: UidListOptions): Promise<number[]> {
    return listUids(this.connection, mailboxPath, options);
  }

  searchRelated(
    mailboxPath: string,
    uidValidity: number,
    messageIds: readonly string[],
    options?: RelatedSearchOptions,
  ): Promise<number[]> {
    return searchRelated(this.connection, mailboxPath, uidValidity, messageIds, options);
  }

  searchText(
    mailboxPath: string,
    uidValidity: number,
    query: RemoteTextSearch,
  ): Promise<RemoteTextSearchResult> {
    return searchText(this.connection, mailboxPath, uidValidity, query);
  }

  fetchMessage(
    mailboxPath: string,
    uid: number,
    options?: RawMessageReadOptions,
  ): Promise<RawMessage | null> {
    const read = { path: mailboxPath, uid };
    return fetchMessage(this.connection, read, options ?? {}, this.receiveCap);
  }

  fetchBodyText(
    mailboxPath: string,
    uid: number,
    options: RemoteBodyTextOptions,
  ): Promise<RemoteBodyText | null> {
    return fetchBodyText(this.connection, mailboxPath, uid, options, this.receiveCap);
  }

  fetchCalendarParts(
    mailboxPath: string,
    uid: number,
    expected?: CalendarReadExpectation,
  ): Promise<string[] | null> {
    return readCalendarParts(this.connection, mailboxPath, uid, this.receiveCap, expected);
  }

  fetchAttachmentParts(
    mailboxPath: string,
    uid: number,
    expected: PartReadExpectation,
  ): Promise<RemoteAttachmentParts | null> {
    return fetchAttachmentParts(this.connection, mailboxPath, uid, expected, this.receiveCap);
  }

  readAttachmentPart(
    mailboxPath: string,
    uid: number,
    request: AttachmentPartRequest,
    sink: AttachmentChunkSink,
  ): Promise<AttachmentPartRead | null> {
    return readAttachmentPart(this.connection, mailboxPath, uid, request, sink, this.receiveCap);
  }

  setFlags(mailboxPath: string, uids: readonly number[], mutation: FlagMutation): Promise<void> {
    return setFlags(this.connection, mailboxPath, uids, mutation);
  }

  setKeywords(
    mailboxPath: string,
    uids: readonly number[],
    mutation: { readonly add: readonly string[]; readonly remove: readonly string[] },
  ): Promise<void> {
    return storeKeywords(this.connection, mailboxPath, uids, mutation);
  }

  purgeKeyword(mailboxPath: string, keyword: string): Promise<void> {
    return purgeKeyword(this.connection, mailboxPath, keyword);
  }

  setLabels(mailboxPath: string, uids: readonly number[], mutation: LabelMutation): Promise<void> {
    return setLabels(this.connection, mailboxPath, uids, mutation);
  }

  move(mailboxPath: string, uids: readonly number[], targetPath: string): Promise<MoveResult> {
    return moveMessages(this.connection, mailboxPath, uids, targetPath);
  }

  append(
    mailboxPath: string,
    source: Uint8Array,
    flags: Partial<MessageFlags>,
  ): Promise<AppendResult> {
    return appendMessage(this.connection, mailboxPath, source, flags);
  }

  async idle(mailboxPath: string, onChange: (change: MailboxChange) => void): Promise<Disposer> {
    const watcher = new IdleWatcher(
      this.factory,
      mailboxPath,
      onChange,
      this.options.idle ?? DEFAULT_IDLE_OPTIONS,
    );
    this.watchers.add(watcher);
    await watcher.start().catch(async (error: unknown) => {
      this.watchers.delete(watcher);
      await watcher.dispose();
      throw error;
    });
    return async () => {
      this.watchers.delete(watcher);
      await watcher.dispose();
    };
  }

  async close(): Promise<void> {
    const watchers = [...this.watchers];
    this.watchers.clear();
    await Promise.all([...watchers.map((watcher) => watcher.dispose()), this.connection.close()]);
  }
}
