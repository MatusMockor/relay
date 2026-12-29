import {
  type ChatAccess,
  NotFoundError,
  type RemoteChatConversation,
  type RemoteChatMember,
} from '@relay/engine';
import { collectPages, cursorOf } from '../api/collect-pages';
import type { SlackConversation } from '../api/slack-schemas';
import type { SlackWebClient } from '../api/slack-web-client';
import type { MessageReferences } from '../text/message-references';
import { isJoined, toRemoteConversation } from './conversation-mapper';
import { toRemoteMember } from './member-mapper';
import { SlackDirectory } from './slack-directory';
import { SlackMemberLoader } from './slack-member-loader';

const PAGE_SIZE = 200;
const MAX_MEMBER_LOOKUPS = 30;
const MAX_CONVERSATION_LOOKUPS = 10;
const CONVERSATION_TYPES = 'public_channel,private_channel,mpim,im';

export class SlackDirectoryLoader {
  private readonly directories = new Map<string, SlackDirectory>();
  private readonly memberLoader: SlackMemberLoader;

  constructor(private readonly api: SlackWebClient) {
    this.memberLoader = new SlackMemberLoader(api);
  }

  of(access: ChatAccess): SlackDirectory {
    const known = this.directories.get(access.connectionId);
    if (known?.selfMemberId === access.selfMemberId) {
      return known;
    }
    const directory = new SlackDirectory(access.selfMemberId);
    this.directories.set(access.connectionId, directory);
    return directory;
  }

  async conversations(access: ChatAccess): Promise<RemoteChatConversation[]> {
    const directory = this.of(access);
    const all = await this.conversationPages(access, false);
    const audible = new Set((await this.conversationPages(access, true)).map(({ id }) => id));
    await this.memberLoader.prime(access, directory);
    await this.loadPartners(access, directory, all);
    const conversations = all.map((conversation) =>
      toRemoteConversation(conversation, !audible.has(conversation.id), directory),
    );
    directory.replaceConversations(conversations);
    return conversations;
  }

  async conversation(
    access: ChatAccess,
    externalId: string,
  ): Promise<RemoteChatConversation | null> {
    const directory = this.of(access);
    const muted = directory.isMuted(externalId);
    const conversation = await this.conversationInfo(access, externalId);
    if (conversation === null || !isJoined(conversation)) {
      directory.rememberConversation(externalId, null);
      return null;
    }
    const ids = [conversation.user ?? ''];
    await this.memberLoader.missing(access, directory, { ids, priority: 'user' });
    const remote = toRemoteConversation(conversation, muted, directory);
    directory.rememberConversation(externalId, remote);
    return remote;
  }

  async members(access: ChatAccess): Promise<RemoteChatMember[]> {
    const members = await this.memberLoader.all(access, this.of(access));
    return members.map(toRemoteMember);
  }

  async member(access: ChatAccess, memberId: string): Promise<RemoteChatMember | null> {
    const member = await this.memberLoader.one(access, this.of(access), memberId, 'user');
    return member === null ? null : toRemoteMember(member);
  }

  async resolve(
    access: ChatAccess,
    references: readonly MessageReferences[],
    authorIds: readonly string[],
  ): Promise<SlackDirectory> {
    const directory = this.of(access);
    const memberIds = references.flatMap((reference) => [...reference.memberIds]);
    const conversationIds = references.flatMap((reference) => [...reference.conversationIds]);
    await Promise.all([
      this.memberLoader.missing(access, directory, {
        ids: [...authorIds, ...memberIds],
        priority: 'user',
        limit: MAX_MEMBER_LOOKUPS,
      }),
      this.nameConversations(access, directory, conversationIds),
      references.some(({ groupIds }) => groupIds.size > 0)
        ? this.loadGroups(access, directory)
        : undefined,
    ]);
    return directory;
  }

  private async loadPartners(
    access: ChatAccess,
    directory: SlackDirectory,
    conversations: readonly SlackConversation[],
  ): Promise<void> {
    const ids = conversations.map(({ user }) => user ?? '');
    const unknown = new Set(ids.filter((id) => id !== '' && !directory.knowsMember(id)));
    if (unknown.size > MAX_MEMBER_LOOKUPS) {
      await this.memberLoader.all(access, directory);
    }
    await this.memberLoader.missing(access, directory, {
      ids,
      priority: 'background',
      limit: MAX_MEMBER_LOOKUPS,
    });
  }

  private async nameConversations(
    access: ChatAccess,
    directory: SlackDirectory,
    ids: readonly string[],
  ): Promise<void> {
    const unknown = [...new Set(ids)].filter((id) => !directory.namesConversation(id));
    await Promise.allSettled(
      unknown.slice(0, MAX_CONVERSATION_LOOKUPS).map(async (id) => {
        const conversation = await this.conversationInfo(access, id);
        directory.nameConversation(id, conversation?.name ?? null);
      }),
    );
  }

  private async loadGroups(access: ChatAccess, directory: SlackDirectory): Promise<void> {
    if (directory.groupsFresh) {
      return;
    }
    try {
      const { usergroups } = await this.api.call(access.credentials, 'usergroups.list', {
        include_users: true,
      });
      directory.replaceGroups(usergroups);
    } catch {
      directory.forgetGroups();
    }
  }

  private async conversationInfo(
    access: ChatAccess,
    externalId: string,
  ): Promise<SlackConversation | null> {
    try {
      const { channel } = await this.api.call(access.credentials, 'conversations.info', {
        channel: externalId,
      });
      return channel;
    } catch (error) {
      if (error instanceof NotFoundError) {
        return null;
      }
      throw error;
    }
  }

  private conversationPages(
    access: ChatAccess,
    excludeMuted: boolean,
  ): Promise<SlackConversation[]> {
    return collectPages(async (cursor) => {
      const page = await this.api.call(
        access.credentials,
        'users.conversations',
        {
          types: CONVERSATION_TYPES,
          limit: PAGE_SIZE,
          exclude_muted: excludeMuted ? true : null,
          cursor,
        },
        { priority: 'background' },
      );
      return { items: page.channels, nextCursor: cursorOf(page.response_metadata) };
    });
  }
}
