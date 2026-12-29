import {
  type ChatAccess,
  type ChatHistoryRequest,
  type ChatMessageLocation,
  type ChatMessageTarget,
  type ChatRemoteSearchRequest,
  type ChatRepliesRequest,
  ProviderError,
  type RemoteChatMessagePage,
  type RemoteChatSearchHit,
} from '@relay/engine';
import { compareChatTs } from '@relay/shared/domain';
import { collectPages, cursorOf } from '../api/collect-pages';
import type { SlackPriority } from '../api/method-lane';
import { SLACK_INVALID_MESSAGE } from '../api/slack-api-errors';
import type { SlackMessage } from '../api/slack-schemas';
import type { SlackWebClient } from '../api/slack-web-client';
import type { SlackDirectoryLoader } from '../directory/slack-directory-loader';
import { httpUrlOrNull } from '../text/http-url';
import { readMessage, readMessages, type SlackMessageTranslator } from './slack-message-translator';
import { readSearchMatches, toSearchHit } from './search-mapper';
import { searchQueryOf } from './search-query';

export interface SlackMessageReaderDeps {
  readonly api: SlackWebClient;
  readonly directories: SlackDirectoryLoader;
  readonly translator: SlackMessageTranslator;
}

const MAX_SEARCH_RESULTS = 100;
const THREAD_LOOKUP_SIZE = 100;

const priorityOf = (request: {
  readonly oldest: string | null;
  readonly awaited?: boolean;
}): SlackPriority => (request.oldest === null || request.awaited === true ? 'user' : 'background');

export class SlackMessageReader {
  constructor(private readonly deps: SlackMessageReaderDeps) {}

  async history(access: ChatAccess, request: ChatHistoryRequest): Promise<RemoteChatMessagePage> {
    const { externalId, oldest, latest, cursor, limit } = request;
    const page = await this.deps.api.call(
      access.credentials,
      'conversations.history',
      { channel: externalId, oldest, latest, cursor, limit },
      { priority: priorityOf(request) },
    );
    const nextCursor = cursorOf(page.response_metadata);
    const read = await this.page(access, externalId, page.messages, nextCursor);
    return { ...read, hasMore: page.has_more === true };
  }

  async replies(access: ChatAccess, request: ChatRepliesRequest): Promise<RemoteChatMessagePage> {
    const { externalId, threadTs, oldest, cursor, limit } = request;
    const page = await this.deps.api.call(
      access.credentials,
      'conversations.replies',
      { channel: externalId, ts: threadTs, oldest, cursor, limit },
      { priority: priorityOf(request) },
    );
    return await this.page(access, externalId, page.messages, cursorOf(page.response_metadata));
  }

  async raw(access: ChatAccess, location: ChatMessageLocation): Promise<SlackMessage | null> {
    const { ts } = location;
    const messages = (await this.around(access, location)).map(readMessage);
    if (messages.includes(null)) {
      throw new ProviderError(SLACK_INVALID_MESSAGE);
    }
    return messages.find((message) => message?.ts === ts) ?? null;
  }

  async search(
    access: ChatAccess,
    { query, within, limit }: ChatRemoteSearchRequest,
  ): Promise<RemoteChatSearchHit[]> {
    const { messages } = await this.deps.api.call(
      access.credentials,
      'search.messages',
      {
        query: searchQueryOf(query, within),
        count: Math.min(limit, MAX_SEARCH_RESULTS),
        sort: 'timestamp',
        sort_dir: 'desc',
      },
      { waitsForLimit: false },
    );
    const matches = readSearchMatches(messages.matches);
    const directory = this.deps.directories.of(access);
    return matches.map((match) => toSearchHit(match, directory)).slice(0, limit);
  }

  async permalink(access: ChatAccess, { externalId, ts }: ChatMessageTarget): Promise<string> {
    const { permalink } = await this.deps.api.call(access.credentials, 'chat.getPermalink', {
      channel: externalId,
      message_ts: ts,
    });
    const url = httpUrlOrNull(permalink);
    if (url === null) {
      throw new ProviderError(SLACK_INVALID_MESSAGE);
    }
    return url;
  }

  private async around(
    access: ChatAccess,
    { externalId, ts, threadTs }: ChatMessageLocation,
  ): Promise<readonly unknown[]> {
    const exact = { channel: externalId, oldest: ts, latest: ts, inclusive: true };
    if (threadTs === null || threadTs === ts) {
      const page = await this.deps.api.call(access.credentials, 'conversations.history', {
        ...exact,
        limit: 1,
      });
      return page.messages;
    }
    return await collectPages(async (cursor) => {
      const page = await this.deps.api.call(access.credentials, 'conversations.replies', {
        ...exact,
        ts: threadTs,
        limit: THREAD_LOOKUP_SIZE,
        cursor,
      });
      return { items: page.messages, nextCursor: cursorOf(page.response_metadata) };
    });
  }

  private async page(
    access: ChatAccess,
    externalId: string,
    raw: readonly unknown[],
    nextCursor: string | null,
  ): Promise<RemoteChatMessagePage> {
    const readable = readMessages(raw);
    const ordered = readable.sort((left, right) => compareChatTs(left.ts, right.ts));
    const messages = await this.deps.translator.translate(access, externalId, ordered);
    return { messages, nextCursor, incomplete: readable.length < raw.length };
  }
}
