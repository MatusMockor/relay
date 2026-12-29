import { type ChatAccess, NotFoundError } from '@relay/engine';
import { collectPages, type CursorPage, cursorOf } from '../api/collect-pages';
import type { SlackPriority } from '../api/method-lane';
import type { SlackUser } from '../api/slack-schemas';
import type { SlackWebClient } from '../api/slack-web-client';
import { toDirectoryMember } from './member-mapper';
import type { DirectoryMember, SlackDirectory } from './slack-directory';

const PAGE_SIZE = 200;

export interface MemberLookup {
  readonly ids: readonly string[];
  readonly priority: SlackPriority;
  readonly limit?: number;
}

export class SlackMemberLoader {
  constructor(private readonly api: SlackWebClient) {}

  async all(access: ChatAccess, directory: SlackDirectory): Promise<DirectoryMember[]> {
    const users = await collectPages((cursor) => this.page(access, cursor));
    return this.remember(directory, users);
  }

  async prime(access: ChatAccess, directory: SlackDirectory): Promise<void> {
    if (!directory.empty) {
      return;
    }
    const page = await this.page(access, null);
    this.remember(directory, page.items);
  }

  async one(
    access: ChatAccess,
    directory: SlackDirectory,
    id: string,
    priority: SlackPriority,
  ): Promise<DirectoryMember | null> {
    try {
      const params = { user: id };
      const { user } = await this.api.call(access.credentials, 'users.info', params, { priority });
      const member = toDirectoryMember(user);
      directory.rememberMember(id, member);
      return member;
    } catch (error) {
      if (!(error instanceof NotFoundError)) {
        throw error;
      }
      directory.rememberMember(id, null);
      return null;
    }
  }

  async missing(
    access: ChatAccess,
    directory: SlackDirectory,
    { ids, priority, limit = ids.length }: MemberLookup,
  ): Promise<void> {
    const unknown = [...new Set(ids)].filter((id) => id !== '' && !directory.knowsMember(id));
    await Promise.allSettled(
      unknown.slice(0, limit).map((id) => this.one(access, directory, id, priority)),
    );
  }

  private remember(directory: SlackDirectory, users: readonly SlackUser[]): DirectoryMember[] {
    const members = users.map(toDirectoryMember);
    for (const member of members) {
      directory.rememberMember(member.id, member);
    }
    return members;
  }

  private async page(access: ChatAccess, cursor: string | null): Promise<CursorPage<SlackUser>> {
    const page = await this.api.call(
      access.credentials,
      'users.list',
      { limit: PAGE_SIZE, cursor },
      { priority: 'background' },
    );
    return { items: page.members, nextCursor: cursorOf(page.response_metadata) };
  }
}
