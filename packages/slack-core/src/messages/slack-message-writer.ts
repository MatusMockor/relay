import {
  type ChatAccess,
  type ChatEditRequest,
  type ChatMessageTarget,
  type ChatReactRequest,
  type ChatSendRequest,
  ForbiddenError,
  NotFoundError,
  type RemoteChatMessage,
  ValidationError,
} from '@relay/engine';
import type { ChatTs } from '@relay/shared/domain';
import { uncertainDelivery } from '../api/slack-api-errors';
import { slackErrorCodeOf } from '../api/slack-error-code';
import type { SlackMessage } from '../api/slack-schemas';
import type { SlackWebClient } from '../api/slack-web-client';
import { outgoingText } from '../text/outgoing-text';
import type { SlackMessageReader } from './slack-message-reader';
import { readMessage, type SlackMessageTranslator } from './slack-message-translator';

export interface SlackMessageWriterDeps {
  readonly api: SlackWebClient;
  readonly reader: SlackMessageReader;
  readonly translator: SlackMessageTranslator;
}

const MAX_TEXT_LENGTH = 40_000;
const NOT_OWN_MESSAGE = 'Upraviť alebo zmazať sa dá len vlastná správa.';
const TOO_LONG_MESSAGE = 'Správa je príliš dlhá.';

const checkedText = (text: string): string => {
  const escaped = outgoingText(text);
  if (escaped.length > MAX_TEXT_LENGTH) {
    throw new ValidationError(TOO_LONG_MESSAGE);
  }
  return escaped;
};

const nowTs = (): ChatTs => {
  const now = Date.now();
  const seconds = Math.floor(now / 1000);
  return `${seconds}.${String(now % 1000).padStart(3, '0')}000`;
};

export class SlackMessageWriter {
  constructor(private readonly deps: SlackMessageWriterDeps) {}

  async send(access: ChatAccess, request: ChatSendRequest): Promise<RemoteChatMessage> {
    const text = checkedText(request.text);
    const posted = await this.deps.api.call(access.credentials, 'chat.postMessage', {
      channel: request.externalId,
      text,
      thread_ts: request.threadTs,
      reply_broadcast: request.threadTs !== null && request.alsoInChannel ? true : null,
    });
    const sent: SlackMessage = {
      ...(readMessage(posted.message) ?? { text }),
      ts: posted.ts,
      user: access.selfMemberId,
    };
    return await this.translated(access, request.externalId, {
      ...sent,
      thread_ts: request.threadTs ?? sent.thread_ts,
      ...(request.threadTs !== null && request.alsoInChannel
        ? { subtype: 'thread_broadcast' }
        : {}),
    });
  }

  async edit(access: ChatAccess, request: ChatEditRequest): Promise<RemoteChatMessage> {
    const text = checkedText(request.text);
    const original = await this.own(access, request);
    if (original === null) {
      throw new NotFoundError('Slack', request.ts);
    }
    await this.deps.api.call(access.credentials, 'chat.update', {
      channel: request.externalId,
      ts: request.ts,
      text,
      parse: 'none',
    });
    return await this.translated(access, request.externalId, {
      ...original,
      text,
      blocks: null,
      edited: { ts: nowTs() },
    });
  }

  async remove(access: ChatAccess, target: ChatMessageTarget): Promise<void> {
    const original = await this.own(access, target);
    if (original === null) {
      return;
    }
    await this.ignoring('message_not_found', () =>
      this.deps.api.call(access.credentials, 'chat.delete', {
        channel: target.externalId,
        ts: target.ts,
      }),
    );
  }

  async react(access: ChatAccess, request: ChatReactRequest): Promise<void> {
    const params = { channel: request.externalId, timestamp: request.ts, name: request.name };
    if (request.active) {
      await this.ignoring('already_reacted', () =>
        this.deps.api.call(access.credentials, 'reactions.add', params),
      );
      return;
    }
    await this.ignoring('no_reaction', () =>
      this.deps.api.call(access.credentials, 'reactions.remove', params),
    );
  }

  async markRead(access: ChatAccess, { externalId, ts }: ChatMessageTarget): Promise<void> {
    await this.deps.api.call(access.credentials, 'conversations.mark', {
      channel: externalId,
      ts,
    });
  }

  private async own(access: ChatAccess, target: ChatMessageTarget): Promise<SlackMessage | null> {
    try {
      const message = await this.deps.reader.raw(access, target);
      if (message !== null && message.user !== access.selfMemberId) {
        throw new ForbiddenError(NOT_OWN_MESSAGE);
      }
      return message;
    } catch (error) {
      if (['message_not_found', 'thread_not_found'].includes(slackErrorCodeOf(error) ?? '')) {
        return null;
      }
      throw error;
    }
  }

  private async translated(
    access: ChatAccess,
    externalId: string,
    message: SlackMessage,
  ): Promise<RemoteChatMessage> {
    const [translated] = await this.deps.translator.translate(access, externalId, [message]);
    if (translated === undefined) {
      throw uncertainDelivery();
    }
    return translated;
  }

  private async ignoring(code: string, action: () => Promise<unknown>): Promise<void> {
    try {
      await action();
    } catch (error) {
      if (slackErrorCodeOf(error) !== code) {
        throw error;
      }
    }
  }
}
