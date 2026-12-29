import {
  type ChatConnectionId,
  type ChatCredentials,
  ChatCredentialsSchema,
} from '@relay/shared/domain';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../errors';
import type { ChatAccess, ChatConnectionRecord } from '../../../model/chat';
import type {
  ChatDeps,
  ChatLiveListener,
  ChatLiveSession,
  ChatProvider,
} from '../../../ports/chat';
import {
  CHAT_MISSING_SECRET_MESSAGE,
  CHAT_UNSUPPORTED_MESSAGE,
  isChatAuthFailure,
  toChatError,
} from './chat-failures';

export type ChatGatewayDeps = Pick<
  ChatDeps,
  'repositories' | 'providers' | 'secrets' | 'events' | 'clock'
>;

type ProviderWork<Result> = (provider: ChatProvider, access: ChatAccess) => Promise<Result>;

const fingerprint = (credentials: ChatCredentials): string =>
  JSON.stringify(ChatCredentialsSchema.parse(credentials));

export class ChatGateway {
  constructor(private readonly deps: ChatGatewayDeps) {}

  async connection(id: ChatConnectionId): Promise<ChatConnectionRecord> {
    const record = await this.deps.repositories.connections.findById(id);
    if (record === null) {
      throw new NotFoundError('Chat connection', id);
    }
    return record;
  }

  provider(kind: ChatConnectionRecord['provider']): ChatProvider {
    const provider = this.deps.providers.get(kind);
    if (provider === null) {
      throw new ValidationError(CHAT_UNSUPPORTED_MESSAGE);
    }
    return provider;
  }

  async call<Result>(id: ChatConnectionId, work: ProviderWork<Result>): Promise<Result> {
    const result = await this.attempt(id, work);
    await this.connection(id);
    return result;
  }

  private async attempt<Result>(id: ChatConnectionId, work: ProviderWork<Result>): Promise<Result> {
    const { provider, access } = await this.open(id);
    try {
      return await work(provider, access);
    } catch (error) {
      await this.noteFailure(access, error);
      throw toChatError(error);
    }
  }

  openLive(id: ChatConnectionId, listener: ChatLiveListener): Promise<ChatLiveSession> {
    return this.attempt(id, (provider, access) =>
      provider.openLive(access, {
        onEvent: (event) => {
          listener.onEvent(event);
        },
        onClosed: (error) => {
          void this.noteFailure(access, error)
            .catch(() => undefined)
            .then(() => {
              listener.onClosed(error);
            });
        },
      }),
    );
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
