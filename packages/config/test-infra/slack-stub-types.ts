import type { StubFailure } from './stub-http';

export type SlackStubRecord = Record<string, unknown>;

export type SlackStubFailure = StubFailure | 'hang' | 'lostReply';

export interface SlackStubRequest {
  readonly method: string;
  readonly authorization: string | null;
  readonly params: Readonly<Record<string, string>>;
  readonly at: number;
}

export interface SlackStubFileRequest {
  readonly path: string;
  readonly authorization: string | null;
}

export interface SlackStubFile {
  readonly contentType: string;
  readonly body: Buffer;
  readonly redirectTo?: string;
}

export interface SlackStubConversation extends SlackStubRecord {
  readonly id: string;
  muted?: boolean;
}

export interface SlackStubMessage extends SlackStubRecord {
  readonly ts: string;
}

export interface SlackStubState {
  readonly team: { id: string; name: string; url: string; icon: string | null };
  readonly self: { userId: string; userToken: string; appToken: string; scopes: string[] };
  readonly users: SlackStubRecord[];
  readonly conversations: SlackStubConversation[];
  readonly messages: Map<string, SlackStubMessage[]>;
  readonly usergroups: SlackStubRecord[];
  readonly emoji: Record<string, string>;
  readonly files: Map<string, SlackStubFile>;
  readonly fileInfo: Map<string, SlackStubRecord>;
  readonly notifiedTexts: string[];
  readonly readMarks: Map<string, string>;
  searchMatches: SlackStubRecord[];
  pageSize: number;
  sentCount: number;
  sentAtSeconds: number;
}
