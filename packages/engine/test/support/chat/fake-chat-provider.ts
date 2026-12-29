import {
  type ChatCredentials,
  type ChatExternalId,
  type ChatFileContent,
  type ChatTs,
  compareChatTs,
} from '@relay/shared/domain';
import type {
  ChatAccess,
  ChatAccount,
  ChatConnectionEpoch,
  ChatEditRequest,
  ChatFileRequest,
  ChatHistoryRequest,
  ChatLiveEvent,
  ChatLiveListener,
  ChatLiveSession,
  ChatMessageLocation,
  ChatMessageTarget,
  ChatProvider,
  ChatReactRequest,
  ChatRemoteSearchRequest,
  ChatRepliesRequest,
  ChatSendRequest,
  Clock,
  RemoteChatConversation,
  RemoteChatEmoji,
  RemoteChatMember,
  RemoteChatMessage,
  RemoteChatMessagePage,
  RemoteChatSearchHit,
  RemoteChatSearchPage,
} from '../../../src';
import { CHAT_ACCOUNT, remoteMessage, tsOf } from './chat-fixtures';
import { sentContent } from './sent-content';

type ProviderMethod = Exclude<keyof ChatProvider, 'kind'>;

export interface ChatProviderCall {
  readonly method: ProviderMethod;
  readonly request: unknown;
}

const isReply = ({ ts, threadTs }: RemoteChatMessage): boolean =>
  threadTs !== null && threadTs !== ts;

const isTarget = (message: RemoteChatMessage, { externalId, ts }: ChatMessageTarget): boolean =>
  message.externalId === externalId && message.ts === ts;

const inRange = (ts: ChatTs, oldest: ChatTs | null, latest: ChatTs | null): boolean =>
  (oldest === null || compareChatTs(ts, oldest) > 0) &&
  (latest === null || compareChatTs(ts, latest) < 0);

const pageOf = (
  messages: readonly RemoteChatMessage[],
  cursor: string | null,
  limit: number,
  unreadable: ReadonlySet<ChatTs>,
): RemoteChatMessagePage => {
  const start = Number(cursor ?? '0');
  const end = start + limit;
  const listed = messages.slice(start, end);
  const readable = listed.filter(({ ts }) => !unreadable.has(ts));
  return {
    messages: readable,
    incomplete: readable.length < listed.length,
    nextCursor: end < messages.length ? String(end) : null,
  };
};

export class FakeChatProvider implements ChatProvider {
  readonly kind = 'slack';
  readonly calls: ChatProviderCall[] = [];
  readonly failures = new Map<ProviderMethod, Error>();
  readonly gates = new Map<ProviderMethod, () => Promise<void>>();
  readonly sessions: { readonly listener: ChatLiveListener; closed: boolean }[] = [];
  readonly unreadable = new Set<ChatTs>();
  readonly files = new Map<ChatExternalId, ChatFileContent>();
  account: ChatAccount = CHAT_ACCOUNT;
  directory: RemoteChatConversation[] = [];
  people: RemoteChatMember[] = [
    { id: 'U1', displayName: 'Alica', avatarUrl: null, isBot: false },
    { id: 'U2', displayName: 'Boris', avatarUrl: null, isBot: false },
  ];
  emoji: RemoteChatEmoji[] = [];
  messages: RemoteChatMessage[] = [];
  hits: RemoteChatSearchHit[] = [];
  hasMoreHits = false;
  halted = false;
  lostReply: { readonly delivered: boolean; readonly error: Error } | null = null;

  constructor(private readonly clock: Clock) {}

  count(method: ProviderMethod): number {
    return this.requests(method).length;
  }

  requests(method: ProviderMethod): unknown[] {
    return this.calls.filter((call) => call.method === method).map(({ request }) => request);
  }

  openSessions(): number {
    return this.sessions.filter(({ closed }) => !closed).length;
  }

  emit(event: ChatLiveEvent): void {
    this.sessions
      .filter(({ closed }) => !closed)
      .forEach(({ listener }) => {
        listener.onEvent(event);
      });
  }

  dropLive(error: Error | null): void {
    this.sessions
      .filter(({ closed }) => !closed)
      .forEach((session) => {
        session.closed = true;
        session.listener.onClosed(error);
      });
  }

  verify(credentials: ChatCredentials): Promise<ChatAccount> {
    return this.answer('verify', credentials, () => this.account);
  }

  conversations(): Promise<RemoteChatConversation[]> {
    return this.answer('conversations', null, () => this.directory);
  }

  conversation(
    _access: ChatAccess,
    externalId: ChatExternalId,
  ): Promise<RemoteChatConversation | null> {
    return this.answer(
      'conversation',
      externalId,
      () => this.directory.find((entry) => entry.externalId === externalId) ?? null,
    );
  }

  history(_access: ChatAccess, request: ChatHistoryRequest): Promise<RemoteChatMessagePage> {
    return this.answer('history', request, () => {
      const found = this.messages
        .filter(({ externalId }) => externalId === request.externalId)
        .filter((message) => !isReply(message) || message.alsoInChannel)
        .filter(({ ts }) => inRange(ts, request.oldest, request.latest))
        .sort((left, right) => compareChatTs(right.ts, left.ts));
      const page = pageOf(found, request.cursor, request.limit, this.unreadable);
      return { ...page, messages: page.messages.toReversed() };
    });
  }

  replies(_access: ChatAccess, request: ChatRepliesRequest): Promise<RemoteChatMessagePage> {
    return this.answer('replies', request, () => {
      const found = this.messages
        .filter(({ externalId }) => externalId === request.externalId)
        .filter(({ ts, threadTs }) => (threadTs ?? ts) === request.threadTs)
        .filter(({ ts }) => ts === request.threadTs || inRange(ts, request.oldest, null))
        .sort((left, right) => compareChatTs(left.ts, right.ts));
      return pageOf(found, request.cursor, request.limit, this.unreadable);
    });
  }

  send(_access: ChatAccess, request: ChatSendRequest): Promise<RemoteChatMessage> {
    return this.answer('send', request, () => {
      const { externalId, threadTs, text, alsoInChannel } = request;
      const message = remoteMessage(this.clock.now(), {
        externalId,
        ts: this.freeTs(externalId),
        threadTs,
        ...this.contentOf(text),
        alsoInChannel,
        authorId: this.account.selfMemberId,
      });
      if (this.lostReply?.delivered !== false) {
        this.messages.push(message);
      }
      return this.lostReply === null ? message : Promise.reject(this.lostReply.error);
    });
  }

  edit(_access: ChatAccess, request: ChatEditRequest): Promise<RemoteChatMessage> {
    return this.answer('edit', request, () => {
      const editedAt = this.clock.now().toISOString();
      const current = this.messages.find((message) => isTarget(message, request));
      const edited = {
        ...(current ?? remoteMessage(this.clock.now(), { ts: request.ts })),
        ...this.contentOf(request.text),
        reactions: [],
        editedAt,
      };
      this.messages = this.messages.map((entry) => (entry === current ? edited : entry));
      return edited;
    });
  }

  remove(_access: ChatAccess, target: ChatMessageLocation): Promise<void> {
    return this.answer('remove', target, () => {
      this.messages = this.messages.filter((message) => !isTarget(message, target));
    });
  }

  react(_access: ChatAccess, request: ChatReactRequest): Promise<void> {
    return this.answer('react', request, () => undefined);
  }

  markRead(_access: ChatAccess, target: ChatMessageTarget): Promise<void> {
    return this.answer('markRead', target, () => undefined);
  }

  members(): Promise<RemoteChatMember[]> {
    return this.answer('members', null, () => this.people);
  }

  member(_access: ChatAccess, memberId: ChatExternalId): Promise<RemoteChatMember | null> {
    return this.answer(
      'member',
      memberId,
      () => this.people.find(({ id }) => id === memberId) ?? null,
    );
  }

  customEmoji(): Promise<RemoteChatEmoji[]> {
    return this.answer('customEmoji', null, () => this.emoji);
  }

  search(_access: ChatAccess, request: ChatRemoteSearchRequest): Promise<RemoteChatSearchPage> {
    return this.answer('search', request, () => ({ hits: this.hits, hasMore: this.hasMoreHits }));
  }

  permalink(_access: ChatAccess, { externalId, ts }: ChatMessageTarget): Promise<string> {
    return this.answer(
      'permalink',
      { externalId, ts },
      () => `https://acme.slack.test/archives/${externalId}/p${ts.replace('.', '')}`,
    );
  }

  readFile(_access: ChatAccess, request: ChatFileRequest): Promise<ChatFileContent> {
    return this.answer(
      'readFile',
      request,
      () => this.files.get(request.fileId) ?? { mimeType: 'text/plain', bytes: new Uint8Array() },
    );
  }

  openLive(access: ChatAccess, listener: ChatLiveListener): Promise<ChatLiveSession> {
    return this.answer('openLive', access.credentials, () => {
      const session = { listener, closed: false };
      this.sessions.push(session);
      return {
        close: () => {
          session.closed = true;
          return Promise.resolve();
        },
      };
    });
  }

  release(connection: ChatConnectionEpoch): void {
    this.calls.push({ method: 'release', request: connection });
  }

  halt(): void {
    this.halted = true;
  }

  resume(): void {
    this.halted = false;
  }

  tsNow(): ChatTs {
    return tsOf(this.clock.now());
  }

  private contentOf(text: string): Pick<RemoteChatMessage, 'text' | 'blocks'> {
    const { people, directory } = this;
    return sentContent(text, { people, conversations: directory });
  }

  private freeTs(externalId: ChatExternalId): ChatTs {
    const taken = new Set(
      this.messages.filter((entry) => entry.externalId === externalId).map(({ ts }) => ts),
    );
    const [seconds = '', micros = ''] = this.tsNow().split('.');
    let offset = 0;
    while (taken.has(`${seconds}.${String(Number(micros) + offset).padStart(6, '0')}`)) {
      offset += 1;
    }
    return `${seconds}.${String(Number(micros) + offset).padStart(6, '0')}`;
  }

  private async answer<Result>(
    method: ProviderMethod,
    request: unknown,
    respond: () => Result | Promise<Result>,
  ): Promise<Result> {
    this.calls.push({ method, request });
    await this.gates.get(method)?.();
    const failure = this.failures.get(method);
    return failure === undefined ? respond() : Promise.reject(failure);
  }
}
