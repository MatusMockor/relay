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
  MoveResult,
  RawMessage,
  RawMessageReadOptions,
  RemoteBodyText,
  RemoteAttachmentParts,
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
} from '../model/remote-mail';
import type { ExpungeRequest, ExpungeResult } from '../model/remote-expunge';
import type { MessageFlags } from '@relay/shared/domain';

export interface UidRange {
  readonly from: number;
  readonly to: number;
}

export type UidScope =
  | { readonly range?: UidRange; readonly among?: never; readonly newest?: never }
  | { readonly among: readonly number[]; readonly range?: never; readonly newest?: never }
  | { readonly newest: number; readonly range?: never; readonly among?: never };

export type UidListOptions = { readonly fresh?: boolean } & UidScope;

export type RelatedSearchMatch = 'all' | 'message-id';

export interface RelatedSearchOptions {
  readonly match?: RelatedSearchMatch;
  readonly since?: Date;
}

export interface MailProvider {
  connect(): Promise<void>;
  listMailboxes(): Promise<RemoteMailbox[]>;
  createMailbox(name: string, parentPath?: string): Promise<RemoteMailbox>;
  renameMailbox(path: string, newPath: string): Promise<RemoteMailbox>;
  deleteMailbox(path: string): Promise<void>;
  status(mailboxPath: string): Promise<RemoteMailboxStatus>;
  fetchSince(mailboxPath: string, cursor: RemoteSyncCursor | null): AsyncIterable<RawMessage>;
  fetchUids(
    mailboxPath: string,
    uidValidity: number,
    uids: readonly number[],
  ): AsyncIterable<RawMessage>;
  fetchWithinLimit(
    mailboxPath: string,
    selection: RemoteSelection,
    limit: SourceFetchLimit,
  ): AsyncIterable<LimitedFetch>;
  fetchThreadHeaders(
    mailboxPath: string,
    uidValidity: number,
    uids: readonly number[],
  ): Promise<RemoteThreadHeaders[]>;
  fetchSummaries(
    mailboxPath: string,
    uidValidity: number,
    uids: readonly number[],
  ): Promise<RemoteMessageSummary[]>;
  fetchEmailIds(
    mailboxPath: string,
    uidValidity: number,
    uids: readonly number[],
  ): Promise<RemoteEmailId[]>;
  fetchFlagChanges(
    mailboxPath: string,
    sinceModseq: string,
    uids?: readonly number[],
  ): AsyncIterable<RemoteFlagChange>;
  listUids(mailboxPath: string, options?: UidListOptions): Promise<number[]>;
  searchRelated(
    mailboxPath: string,
    uidValidity: number,
    messageIds: readonly string[],
    options?: RelatedSearchOptions,
  ): Promise<number[]>;
  searchText(
    mailboxPath: string,
    uidValidity: number,
    query: RemoteTextSearch,
  ): Promise<RemoteTextSearchResult>;
  fetchMessage(
    mailboxPath: string,
    uid: number,
    options?: RawMessageReadOptions,
  ): Promise<RawMessage | null>;
  fetchBodyText(
    mailboxPath: string,
    uid: number,
    options: RemoteBodyTextOptions,
  ): Promise<RemoteBodyText | null>;
  fetchCalendarParts(
    mailboxPath: string,
    uid: number,
    expected?: { readonly uidValidity: number },
  ): Promise<string[] | null>;
  fetchAttachmentParts(
    mailboxPath: string,
    uid: number,
    options: { readonly uidValidity: number },
  ): Promise<RemoteAttachmentParts | null>;
  readAttachmentPart(
    mailboxPath: string,
    uid: number,
    request: AttachmentPartRequest,
    sink: AttachmentChunkSink,
  ): Promise<AttachmentPartRead | null>;
  setFlags(mailboxPath: string, uids: readonly number[], mutation: FlagMutation): Promise<void>;
  setKeywords(
    mailboxPath: string,
    uids: readonly number[],
    mutation: { readonly add: readonly string[]; readonly remove: readonly string[] },
  ): Promise<void>;
  purgeKeyword(mailboxPath: string, keyword: string): Promise<void>;
  setLabels(mailboxPath: string, uids: readonly number[], mutation: LabelMutation): Promise<void>;
  move(mailboxPath: string, uids: readonly number[], targetPath: string): Promise<MoveResult>;
  expunge(mailboxPath: string, request: ExpungeRequest): Promise<ExpungeResult>;
  searchEmailIds(mailboxPath: string, emailIds: readonly string[]): Promise<string[]>;
  append(
    mailboxPath: string,
    source: Uint8Array,
    flags: Partial<MessageFlags>,
  ): Promise<AppendResult>;
  idle(mailboxPath: string, onChange: (change: MailboxChange) => void): Promise<Disposer>;
  close(): Promise<void>;
  abort(): void;
}
