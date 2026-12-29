import type { RemoteChatConversation, RemoteChatMember } from '@relay/engine';
import type { SlackUserGroup } from '../api/slack-schemas';
import type { MessageReferences } from '../text/message-references';
import type { SlackLabels } from '../text/slack-labels';

export interface DirectoryMember extends RemoteChatMember {
  readonly handle: string | null;
}

const GROUPS_TTL_MS = 60 * 60 * 1000;

export class SlackDirectory implements SlackLabels {
  private readonly members = new Map<string, DirectoryMember | null>();
  private readonly conversations = new Map<string, RemoteChatConversation | null>();
  private readonly conversationNames = new Map<string, string | null>();
  private readonly muted = new Set<string>();
  private readonly groups = new Map<string, string>();
  private readonly ownGroups = new Set<string>();
  private groupsLoadedAt: number | null = null;

  constructor(readonly selfMemberId: string) {}

  get empty(): boolean {
    return this.members.size === 0;
  }

  get groupsFresh(): boolean {
    return this.groupsLoadedAt !== null && Date.now() - this.groupsLoadedAt < GROUPS_TTL_MS;
  }

  profile(id: string): DirectoryMember | null {
    return this.members.get(id) ?? null;
  }

  knowsMember(id: string): boolean {
    return this.members.has(id);
  }

  knowsConversation(id: string): boolean {
    return this.conversations.has(id);
  }

  joined(id: string): RemoteChatConversation | null {
    return this.conversations.get(id) ?? null;
  }

  member(id: string): string | null {
    return this.profile(id)?.displayName ?? null;
  }

  memberByHandle(handle: string): DirectoryMember | null {
    return [...this.members.values()].find((member) => member?.handle === handle) ?? null;
  }

  conversation(id: string): string | null {
    return this.conversations.get(id)?.name ?? this.conversationNames.get(id) ?? null;
  }

  namesConversation(id: string): boolean {
    return this.conversation(id) !== null || this.conversationNames.has(id);
  }

  nameConversation(id: string, name: string | null): void {
    this.conversationNames.set(id, name);
  }

  isMuted(id: string): boolean {
    return this.muted.has(id);
  }

  group(id: string): string | null {
    return this.groups.get(id) ?? null;
  }

  mentionsSelf(references: MessageReferences): boolean {
    return (
      references.broadcast ||
      references.memberIds.has(this.selfMemberId) ||
      [...references.groupIds].some((id) => this.ownGroups.has(id))
    );
  }

  rememberMember(id: string, member: DirectoryMember | null): void {
    this.members.set(id, member);
  }

  rememberConversation(id: string, conversation: RemoteChatConversation | null): void {
    this.conversations.set(id, conversation);
  }

  replaceConversations(conversations: readonly RemoteChatConversation[]): void {
    this.conversations.clear();
    this.muted.clear();
    for (const conversation of conversations) {
      this.conversations.set(conversation.externalId, conversation);
      if (conversation.muted) {
        this.muted.add(conversation.externalId);
      }
    }
  }

  forgetConversation(id: string): void {
    this.conversations.delete(id);
  }

  replaceGroups(groups: readonly SlackUserGroup[]): void {
    this.groups.clear();
    this.ownGroups.clear();
    for (const group of groups) {
      this.groups.set(group.id, group.handle ?? group.name ?? group.id);
      if (group.users?.includes(this.selfMemberId) === true) {
        this.ownGroups.add(group.id);
      }
    }
    this.groupsLoadedAt = Date.now();
  }

  forgetGroups(): void {
    this.groupsLoadedAt = null;
  }
}
