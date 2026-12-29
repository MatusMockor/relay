import type { ChatAccess, ChatLiveEvent } from '@relay/engine';
import { ChatReactionNameSchema } from '@relay/shared/domain';
import { toDirectoryMember } from '../directory/member-mapper';
import type { SlackDirectoryLoader } from '../directory/slack-directory-loader';
import { parentTsOf } from '../messages/message-kind';
import { readMessage, type SlackMessageTranslator } from '../messages/slack-message-translator';
import {
  ConversationEventSchema,
  MembershipEventSchema,
  MessageEventSchema,
  ReactionEventSchema,
  type SlackMessageEvent,
  UserEventSchema,
} from './live-event-schemas';
import type { SlackRawEvent } from './socket-frames';

const CONVERSATION_EVENTS: ReadonlySet<string> = new Set([
  'channel_archive',
  'channel_deleted',
  'channel_left',
  'channel_rename',
  'channel_unarchive',
  'group_archive',
  'group_close',
  'group_left',
  'group_open',
  'group_rename',
  'group_unarchive',
  'im_close',
  'im_created',
  'im_open',
]);

const MISSED: ChatLiveEvent = { type: 'resync' };

export interface SlackLiveTranslatorDeps {
  readonly directories: SlackDirectoryLoader;
  readonly translator: SlackMessageTranslator;
}

export class SlackLiveTranslator {
  constructor(
    private readonly deps: SlackLiveTranslatorDeps,
    private readonly access: ChatAccess,
  ) {}

  async translate(event: SlackRawEvent): Promise<ChatLiveEvent[]> {
    if (event.type === 'message') {
      return await this.message(event);
    }
    if (event.type === 'reaction_added' || event.type === 'reaction_removed') {
      return await this.reaction(event);
    }
    if (event.type === 'member_joined_channel' || event.type === 'member_left_channel') {
      return this.membership(event);
    }
    if (event.type === 'user_change' || event.type === 'team_join') {
      return this.member(event);
    }
    if (event.type === 'emoji_changed') {
      return [{ type: 'emojiChanged' }];
    }
    if (event.type.startsWith('subteam_')) {
      this.directory.forgetGroups();
      return [];
    }
    return CONVERSATION_EVENTS.has(event.type) ? this.conversation(event) : [];
  }

  private get directory() {
    return this.deps.directories.of(this.access);
  }

  private async message(raw: SlackRawEvent): Promise<ChatLiveEvent[]> {
    const parsed = MessageEventSchema.safeParse(raw);
    if (!parsed.success) {
      return [MISSED];
    }
    const event = parsed.data;
    const discovered = await this.discover(event.channel);
    if (discovered === null) {
      return [];
    }
    if (event.subtype === 'message_deleted') {
      return [...discovered, ...this.removal(event)];
    }
    const isNested = event.message != null;
    if (!isNested && event.hidden === true) {
      return discovered;
    }
    const message = readMessage(isNested ? event.message : raw);
    if (message === null) {
      return [...discovered, MISSED];
    }
    const messages = await this.deps.translator.translate(this.access, event.channel, [message]);
    const change = isNested ? 'updated' : 'created';
    return [
      ...discovered,
      ...messages.map((item): ChatLiveEvent => ({ type: 'message', change, message: item })),
    ];
  }

  private removal(event: SlackMessageEvent): ChatLiveEvent[] {
    const ts = event.deleted_ts ?? event.previous_message?.ts ?? null;
    if (ts === null) {
      return [MISSED];
    }
    const threadTs = parentTsOf({ ts, thread_ts: event.previous_message?.thread_ts });
    return [{ type: 'messageRemoved', externalId: event.channel, ts, threadTs }];
  }

  private async discover(externalId: string): Promise<ChatLiveEvent[] | null> {
    if (this.directory.knowsConversation(externalId)) {
      return this.directory.joined(externalId) === null ? null : [];
    }
    const conversation = await this.deps.directories.conversation(this.access, externalId);
    return conversation === null ? null : [{ type: 'conversationsChanged', externalId }];
  }

  private async reaction(raw: SlackRawEvent): Promise<ChatLiveEvent[]> {
    const parsed = ReactionEventSchema.safeParse(raw);
    if (!parsed.success || !ChatReactionNameSchema.safeParse(parsed.data.reaction).success) {
      return [];
    }
    const { item, reaction, user } = parsed.data;
    const discovered = await this.discover(item.channel);
    if (discovered === null) {
      return [];
    }
    return [
      ...discovered,
      {
        type: 'reaction',
        externalId: item.channel,
        ts: item.ts,
        name: reaction,
        memberId: user,
        active: raw.type === 'reaction_added',
      },
    ];
  }

  private membership(raw: SlackRawEvent): ChatLiveEvent[] {
    const parsed = MembershipEventSchema.safeParse(raw);
    if (!parsed.success || parsed.data.user !== this.access.selfMemberId) {
      return [];
    }
    return this.conversation(raw);
  }

  private member(raw: SlackRawEvent): ChatLiveEvent[] {
    const parsed = UserEventSchema.safeParse(raw);
    if (!parsed.success) {
      return [];
    }
    const member = toDirectoryMember(parsed.data.user);
    this.directory.rememberMember(member.id, member);
    return [{ type: 'membersChanged', memberId: member.id }];
  }

  private conversation(raw: SlackRawEvent): ChatLiveEvent[] {
    const parsed = ConversationEventSchema.safeParse(raw);
    if (!parsed.success) {
      return [{ type: 'conversationsChanged', externalId: null }];
    }
    this.directory.forgetConversation(parsed.data.channel);
    return [{ type: 'conversationsChanged', externalId: parsed.data.channel }];
  }
}
