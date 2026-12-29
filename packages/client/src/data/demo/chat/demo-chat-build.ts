import {
  type ChatConnection,
  type ChatConversation,
  type ChatConversationId,
  chatConversationId,
  type ChatCustomEmoji,
  type ChatMember,
  type ChatMessage,
  chatMessageId,
  type ChatTs,
  slackConnectionId,
} from '@relay/shared';
import { demoBlocks, demoPlainText } from './demo-chat-blocks';
import type {
  DemoChatConversationSeed,
  DemoChatMessageSeed,
  DemoChatWorkspaceSeed,
} from './demo-chat-types';

export interface DemoChatWorkspace {
  readonly connection: ChatConnection;
  readonly conversations: readonly ChatConversation[];
  readonly members: readonly ChatMember[];
  readonly emoji: readonly ChatCustomEmoji[];
  readonly messages: ReadonlyMap<ChatConversationId, readonly ChatMessage[]>;
}

export const demoTs = (at: number, order: number): ChatTs =>
  `${String(Math.floor(at / 1_000))}.${String(order).padStart(6, '0')}`;

export const demoTsBefore = (ts: ChatTs): ChatTs => {
  const [seconds = '', fraction = ''] = ts.split('.');
  return `${seconds}.${String(Math.max(0, Number(fraction) - 1)).padStart(6, '0')}`;
};

export const demoLatestOf = (messages: readonly ChatMessage[]): ChatConversation['latest'] => {
  const last = messages.findLast(
    (message) => message.threadTs === null || message.threadTs === message.ts,
  );
  if (last === undefined) {
    return null;
  }
  return { authorName: last.authorName, text: last.text, ts: last.ts, sentAt: last.sentAt };
};

const buildMessages = (
  workspace: DemoChatWorkspaceSeed,
  conversationId: ChatConversationId,
  seeds: readonly DemoChatMessageSeed[],
  now: Date,
): ChatMessage[] => {
  let order = 0;
  const nameOf = (id: string): string =>
    workspace.members.find((member) => member.id === id)?.displayName ?? id;
  const build = (seed: DemoChatMessageSeed, parentTs: ChatTs | null): ChatMessage[] => {
    order += 1;
    const at = now.getTime() - seed.minutesAgo * 60_000;
    const ts = demoTs(at, order);
    const replies = (seed.replies ?? []).flatMap((reply) => build(reply, ts));
    const message: ChatMessage = {
      id: chatMessageId(conversationId, ts),
      conversationId,
      ts,
      threadTs: replies.length > 0 ? ts : parentTs,
      authorId: seed.author,
      authorName: seed.author === null ? workspace.name : nameOf(seed.author),
      authorAvatarUrl: null,
      sentAt: new Date(at).toISOString(),
      editedAt: seed.edited === true ? new Date(at + 60_000).toISOString() : null,
      text: demoPlainText(seed.text, nameOf),
      blocks: seed.blocks ?? demoBlocks(seed.text, nameOf),
      reactions: (seed.reactions ?? []).map(([name, memberIds]) => ({
        name,
        count: memberIds.length,
        mine: memberIds.includes(workspace.selfId),
        memberIds: [...memberIds],
      })),
      files: seed.files ?? [],
      replyCount: replies.length,
      latestReplyAt: replies.at(-1)?.sentAt ?? null,
      isOwn: seed.author === workspace.selfId,
      isSystem: seed.author === null,
      alsoInChannel: false,
    };
    return [message, ...replies];
  };
  return seeds.flatMap((seed) => build(seed, null));
};

const buildConversation = (
  workspace: DemoChatWorkspaceSeed,
  seed: DemoChatConversationSeed,
  id: ChatConversationId,
  messages: readonly ChatMessage[],
): ChatConversation => {
  const unread = seed.unread ?? 0;
  const roots = messages.filter((message) => message.threadTs === null || message.replyCount > 0);
  const lastRead = roots[roots.length - 1 - unread] ?? null;
  const first = roots[0] ?? null;
  return {
    id,
    connectionId: slackConnectionId(workspace.teamId, workspace.selfId),
    kind: seed.kind,
    name: seed.name,
    topic: seed.topic ?? null,
    memberId: seed.memberId ?? null,
    muted: seed.muted ?? false,
    archived: false,
    visible: seed.hidden !== true,
    lastReadTs: lastRead?.ts ?? (first === null ? null : demoTsBefore(first.ts)),
    latest: demoLatestOf(messages),
    unreadCount: unread,
    mentionCount: seed.mentions ?? 0,
  };
};

export const buildDemoWorkspace = (
  seed: DemoChatWorkspaceSeed,
  now: Date,
  canWrite: boolean,
): DemoChatWorkspace => {
  const connectionId = slackConnectionId(seed.teamId, seed.selfId);
  const messages = new Map<ChatConversationId, readonly ChatMessage[]>();
  const conversations = seed.conversations.map((conversation) => {
    const id = chatConversationId(connectionId, conversation.externalId);
    const built = buildMessages(seed, id, conversation.messages, now);
    messages.set(id, built);
    return buildConversation(seed, conversation, id, built);
  });
  const self = seed.members.find((member) => member.id === seed.selfId);
  return {
    connection: {
      id: connectionId,
      provider: 'slack',
      workspaceName: seed.name,
      workspaceUrl: seed.url,
      workspaceIconUrl: null,
      selfMemberId: seed.selfId,
      selfName: self?.displayName ?? 'Ty',
      status: 'ok',
      lastError: null,
      canWrite,
      agentAccess: false,
      showAll: seed.showAll,
    },
    conversations,
    members: seed.members.map((member) => ({
      id: member.id,
      connectionId,
      displayName: member.displayName,
      avatarUrl: null,
      isBot: member.isBot ?? false,
      isSelf: member.id === seed.selfId,
    })),
    emoji: seed.emoji.map(([name, url]) => ({ connectionId, name, url })),
    messages,
  };
};
