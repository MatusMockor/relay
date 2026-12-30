import type {
  ChatAccess,
  ChatRemoteSearchRequest,
  RemoteChatSearchHit,
  RemoteChatSearchPage,
} from '@relay/engine';
import type { SlackWebClient } from '../api/slack-web-client';
import type { SlackDirectoryLoader } from '../directory/slack-directory-loader';
import { readSearchMatches, toSearchHit } from './search-mapper';
import { searchQueryOf, type SlackSearchQuery } from './search-query';

export interface SlackMessageSearcherDeps {
  readonly api: SlackWebClient;
  readonly directories: SlackDirectoryLoader;
}

interface SearchedPage {
  readonly hits: readonly RemoteChatSearchHit[];
  readonly last: boolean;
}

export const MAX_SEARCH_PAGES = 5;
const MAX_SEARCH_RESULTS = 100;
const NOTHING: RemoteChatSearchPage = { hits: [], hasMore: false };

export class SlackMessageSearcher {
  constructor(private readonly deps: SlackMessageSearcherDeps) {}

  async search(
    access: ChatAccess,
    { query, within, limit }: ChatRemoteSearchRequest,
  ): Promise<RemoteChatSearchPage> {
    const asked = searchQueryOf(query, within);
    if (asked === null) {
      return NOTHING;
    }
    if (within === null || asked.narrowed) {
      const { hits, last } = await this.page(access, asked, 1, Math.min(limit, MAX_SEARCH_RESULTS));
      return { hits: hits.slice(0, limit), hasMore: !last };
    }
    return this.sift(access, asked, within.externalId, limit);
  }

  private async sift(
    access: ChatAccess,
    asked: SlackSearchQuery,
    externalId: string,
    limit: number,
  ): Promise<RemoteChatSearchPage> {
    const kept: RemoteChatSearchHit[] = [];
    for (let number = 1; number <= MAX_SEARCH_PAGES; number += 1) {
      const page = await this.nextPage(access, asked, number);
      if (page === null) {
        break;
      }
      kept.push(...page.hits.filter((hit) => hit.externalId === externalId));
      if (page.last || kept.length >= limit) {
        return { hits: kept.slice(0, limit), hasMore: !page.last || kept.length > limit };
      }
    }
    return { hits: kept, hasMore: true };
  }

  private nextPage(
    access: ChatAccess,
    asked: SlackSearchQuery,
    number: number,
  ): Promise<SearchedPage | null> {
    const page = this.page(access, asked, number, MAX_SEARCH_RESULTS);
    return number === 1 ? page : page.catch(() => null);
  }

  private async page(
    access: ChatAccess,
    { text }: SlackSearchQuery,
    number: number,
    count: number,
  ): Promise<SearchedPage> {
    const { messages } = await this.deps.api.call(
      access.credentials,
      'search.messages',
      { query: text, count, page: number, sort: 'timestamp', sort_dir: 'desc' },
      { waitsForLimit: false },
    );
    const directory = this.deps.directories.of(access);
    return {
      hits: readSearchMatches(messages.matches).map((match) => toSearchHit(match, directory)),
      last: messages.paging == null || number >= messages.paging.pages,
    };
  }
}
