import type { MailboxRole, MessageFlags } from '@relay/shared/domain';

export interface RemoteMailbox {
  readonly path: string;
  readonly name: string;
  readonly delimiter: string | null;
  readonly role: MailboxRole;
  readonly subscribed: boolean;
}

export interface RemoteMailboxStatus {
  readonly path: string;
  readonly uidValidity: number;
  readonly uidNext: number;
  readonly highestModseq: string | null;
  readonly messages: number;
  readonly unseen: number;
}

export interface RemoteSyncCursor {
  readonly uidValidity: number;
  readonly lastUid: number;
  readonly highestModseq: string | null;
}

export interface RemoteMessageMeta {
  readonly uid: number;
  readonly flags: MessageFlags;
  readonly keywords: readonly string[];
  readonly labels: readonly string[] | null;
  readonly emailId: string | null;
  readonly internalDate: string;
}

export interface RemoteEmailId {
  readonly uid: number;
  readonly emailId: string | null;
}

export interface RawMessage extends RemoteMessageMeta {
  readonly mailboxPath: string;
  readonly size: number;
  readonly modseq: string | null;
  readonly source: Uint8Array;
}

export interface RawMessageReadOptions {
  readonly maxSourceBytes?: number;
}

export interface RemoteBodyTextOptions {
  readonly uidValidity: number;
  readonly maxBytes: number;
}

export type RemoteBodyText =
  | { readonly kind: 'source'; readonly source: Uint8Array; readonly bytes: number }
  | {
      readonly kind: 'parts';
      readonly source: Uint8Array;
      readonly complete: boolean;
      readonly bytes: number;
    }
  | { readonly kind: 'too_large'; readonly messageIdHeader: string | null; readonly bytes: number }
  | { readonly kind: 'incomplete'; readonly bytes: number };

export interface RemoteAttachmentMeta {
  readonly filename: string | null;
  readonly contentType: string;
  readonly size: number;
  readonly contentId: string | null;
  readonly inline: boolean;
}

export interface RemoteAttachmentPart extends RemoteAttachmentMeta {
  readonly section: string;
  readonly encoding: string;
  readonly encodedBytes?: number;
  readonly position: number;
  readonly inlineText: boolean;
}

export interface RemoteAttachmentParts {
  readonly messageIdHeader: string | null;
  readonly parts: readonly RemoteAttachmentPart[];
}

export interface AttachmentPartRequest {
  readonly uidValidity: number;
  readonly section: string;
  readonly maxBytes: number;
  readonly encoding?: string;
  readonly encodedBytes?: number;
}

export type AttachmentPartRead =
  | { readonly kind: 'read'; readonly bytes: number }
  | { readonly kind: 'too_large' };

export type AttachmentChunkSink = (chunk: Uint8Array) => Promise<void>;

export interface RemoteMessageSummary extends RemoteMessageMeta {
  readonly size: number;
  readonly modseq: string | null;
  readonly header: Uint8Array;
  readonly snippet: string;
  readonly attachments: readonly RemoteAttachmentMeta[];
}

export type RemoteTextSearchField = 'all' | 'from' | 'subject';

export interface RemoteTextSearch {
  readonly terms: readonly string[];
  readonly field: RemoteTextSearchField;
  readonly before?: Date;
  readonly limit: number;
}

export interface RemoteTextSearchResult {
  readonly uids: readonly number[];
  readonly complete: boolean;
}

export interface RemoteThreadHeaders {
  readonly uid: number;
  readonly internalDate: string;
  readonly date: string;
  readonly subject: string;
  readonly messageId: string | null;
  readonly inReplyTo: readonly string[];
  readonly references: readonly string[];
  readonly meta?: RemoteMessageMeta;
}

export interface RemoteFlagChange {
  readonly uid: number;
  readonly flags: MessageFlags;
  readonly keywords: readonly string[];
  readonly labels: readonly string[] | null;
  readonly modseq: string | null;
}

export type MailFlag = keyof MessageFlags;

export interface LabelMutation {
  readonly add: readonly string[];
  readonly remove: readonly string[];
}

export interface FlagMutation {
  readonly add: readonly MailFlag[];
  readonly remove: readonly MailFlag[];
}

export interface MoveResult {
  readonly uidMap: ReadonlyMap<number, number>;
}

export interface AppendResult {
  readonly uid: number | null;
  readonly uidValidity: number | null;
}

export type MailboxChange =
  | { readonly type: 'exists'; readonly mailboxPath: string; readonly count: number }
  | { readonly type: 'expunge'; readonly mailboxPath: string; readonly uid: number | null }
  | { readonly type: 'flags'; readonly mailboxPath: string; readonly uid: number | null };

export type Disposer = () => Promise<void>;

export interface SourceFetchLimit {
  readonly maxSourceBytes: number;
  readonly maxBatchBytes: number;
}

export type RemoteSelection =
  | { readonly kind: 'since'; readonly cursor: RemoteSyncCursor | null }
  | { readonly kind: 'uids'; readonly uidValidity: number; readonly uids: readonly number[] };

export type LimitedFailureScope = 'message' | 'batch';

export type LimitedFetch =
  | { readonly kind: 'source'; readonly message: RawMessage }
  | { readonly kind: 'summary'; readonly summary: RemoteMessageSummary }
  | {
      readonly kind: 'failed';
      readonly uid: number;
      readonly reason: string;
      readonly scope: LimitedFailureScope;
    };
