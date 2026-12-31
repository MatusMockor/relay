import {
  type ChatConnectionId,
  type ChatCredentials,
  ChatCredentialsSchema,
} from '@relay/shared/domain';
import {
  ChatUnreachableError,
  ForbiddenError,
  NotFoundError,
  ProviderError,
  RateLimitedError,
  ValidationError,
} from '../../../errors';
import type {
  ChatAccess,
  ChatConnectionRecord,
  ChatLiveEvent,
  RemoteChatMessagePage,
} from '../../../model/chat';
import type {
  ChatDeps,
  ChatHistoryRequest,
  ChatLiveListener,
  ChatLiveSession,
  ChatProvider,
} from '../../../ports/chat';
import { untilAborted } from './chat-abort';
import {
  CHAT_MISSING_SECRET_MESSAGE,
  CHAT_STOPPED_MESSAGE,
  CHAT_UNSUPPORTED_MESSAGE,
  isChatAuthFailure,
  toChatError,
} from './chat-failures';
import type { ChatReachability } from './chat-reachability';
import type { ChatRunMark, ChatRunState } from './chat-run-state';

export type ChatGatewayDeps = Pick<
  ChatDeps,
  'repositories' | 'providers' | 'secrets' | 'events' | 'clock'
>;

type ProviderWork<Result> = (provider: ChatProvider, access: ChatAccess) => Promise<Result>;

const fingerprint = (credentials: ChatCredentials): string =>
  JSON.stringify(ChatCredentialsSchema.parse(credentials));

export class ChatGateway {
  constructor(
    private readonly deps: ChatGatewayDeps,
    private readonly reachability: ChatReachability,
    private readonly run: ChatRunState,
  ) {}

  async connection(id: ChatConnectionId): Promise<ChatConnectionRecord> {
    const record = await this.deps.repositories.connections.findById(id);
    if (record === null) {
      throw new NotFoundError('Chat connection', id);
    }
    return record;
  }

  provider(kind: ChatConnectionRecord['provider']): ChatProvider {
    this.run.assertAudible();
    const provider = this.deps.providers.get(kind);
    if (provider === null) {
      throw new ValidationError(CHAT_UNSUPPORTED_MESSAGE);
    }
    return provider;
  }

  async fetch<Result>(
    id: ChatConnectionId,
    work: ProviderWork<Result>,
    signal?: AbortSignal,
  ): Promise<Result> {
    if (signal?.aborted === true) {
      throw new ProviderError(CHAT_STOPPED_MESSAGE);
    }
    const result = await untilAborted(this.call(id, work), signal);
    await this.connection(id);
    return result;
  }

  async history(
    id: ChatConnectionId,
    request: ChatHistoryRequest,
    signal?: AbortSignal,
  ): Promise<RemoteChatMessagePage> {
    const mark = this.run.mark();
    const page = await this.fetch(
      id,
      (provider, access) => provider.history(access, request),
      signal,
    );
    this.whileCurrent(mark, () => {
      this.reachability.silence.noteHistory(id, page.messages);
    });
    return page;
  }

  async call<Result>(id: ChatConnectionId, work: ProviderWork<Result>): Promise<Result> {
    const mark = this.run.mark();
    const { provider, access } = await this.open(id);
    this.run.assertAudible();
    try {
      const result = await work(provider, access);
      this.whileCurrent(mark, () => {
        this.reachability.reached(id);
      });
      return result;
    } catch (error) {
      this.noteReach(id, error, mark);
      await this.noteFailure(access, error);
      throw toChatError(error);
    }
  }

  async openLive(id: ChatConnectionId, listener: ChatLiveListener): Promise<ChatLiveSession> {
    const mark = this.run.mark();
    const restored = () => {
      this.whileCurrent(mark, () => {
        this.reachability.reached(id);
        this.reachability.liveReached(id);
      });
    };
    const listening = () => {
      restored();
      this.whileCurrent(mark, () => {
        this.reachability.silence.opened(id);
      });
    };
    const heard = ({ type }: ChatLiveEvent) => {
      if (type === 'resync') {
        return;
      }
      this.whileCurrent(mark, () => {
        this.reachability.silence.heard(id);
      });
    };
    const deaf = () => {
      this.whileCurrent(mark, () => {
        this.reachability.silence.closed(id);
      });
    };
    const interrupted = (error: unknown) => {
      deaf();
      this.noteReach(id, error, mark);
      if (isChatAuthFailure(error)) {
        return;
      }
      this.whileCurrent(mark, () => {
        this.reachability.liveLost(id);
      });
    };
    const session = await this.call(id, (provider, access) =>
      provider.openLive(access, {
        onEvent: (event) => {
          restored();
          heard(event);
          listener.onEvent(event);
        },
        onClosed: (error) => {
          interrupted(error);
          void this.noteFailure(access, error)
            .catch(() => undefined)
            .then(() => {
              listener.onClosed(error);
            });
        },
        onInterrupted: (error) => {
          interrupted(error);
          listener.onInterrupted?.(error);
        },
        onRestored: () => {
          listening();
          listener.onRestored?.();
        },
      }),
    ).catch((error: unknown) => {
      interrupted(error);
      throw error;
    });
    listening();
    return {
      close: () => {
        deaf();
        return session.close();
      },
    };
  }

  private async open(
    id: ChatConnectionId,
  ): Promise<{ readonly provider: ChatProvider; readonly access: ChatAccess }> {
    const record = await this.connection(id);
    const provider = this.provider(record.provider);
    const credentials = await this.deps.secrets.get(id);
    if (credentials === null) {
      await this.markFailed(id, CHAT_MISSING_SECRET_MESSAGE);
      throw new ForbiddenError(CHAT_MISSING_SECRET_MESSAGE);
    }
    return {
      provider,
      access: {
        connectionId: id,
        connectedAt: record.createdAt,
        externalWorkspaceId: record.externalWorkspaceId,
        selfMemberId: record.selfMemberId,
        credentials,
      },
    };
  }

  private whileCurrent(mark: ChatRunMark, note: () => void): void {
    if (!this.run.isCurrent(mark)) {
      return;
    }
    note();
  }

  private noteReach(id: ChatConnectionId, error: unknown, mark: ChatRunMark): void {
    if (!this.run.isCurrent(mark)) {
      return;
    }
    if (error instanceof ChatUnreachableError) {
      this.reachability.lost(id);
      return;
    }
    if (error instanceof RateLimitedError || isChatAuthFailure(error)) {
      this.reachability.reached(id);
    }
  }

  private async noteFailure(access: ChatAccess, error: unknown): Promise<void> {
    if (!isChatAuthFailure(error)) {
      return;
    }
    const current = await this.deps.secrets.get(access.connectionId);
    if (current === null || fingerprint(current) !== fingerprint(access.credentials)) {
      return;
    }
    await this.markFailed(access.connectionId, error.message);
  }

  private async markFailed(id: ChatConnectionId, lastError: string): Promise<void> {
    const record = await this.deps.repositories.connections.findById(id);
    if (record === null || (record.status === 'error' && record.lastError === lastError)) {
      return;
    }
    await this.deps.repositories.connections.recordStatus(id, {
      status: 'error',
      lastError,
      updatedAt: this.deps.clock.now().toISOString(),
    });
    await this.deps.events.publish({ type: 'connection.changed', connectionId: id });
  }
}
