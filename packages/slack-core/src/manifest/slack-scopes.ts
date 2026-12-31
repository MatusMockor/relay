import type { SlackMethod } from '../api/slack-methods';
import type { CONVERSATION_EVENTS } from '../live/slack-event-names';

export const SOCKET_SCOPE = 'connections:write';

const READ = ['channels:read', 'groups:read', 'im:read', 'mpim:read'] as const;
const HISTORY = ['channels:history', 'groups:history', 'im:history', 'mpim:history'] as const;
const MARK = ['channels:write', 'groups:write', 'im:write', 'mpim:write'] as const;

type UserMethod = Exclude<SlackMethod, 'apps.connections.open'>;

export const METHOD_SCOPES: Readonly<Record<UserMethod, readonly string[]>> = {
  'auth.test': [],
  'chat.delete': ['chat:write'],
  'chat.getPermalink': [],
  'chat.postMessage': ['chat:write'],
  'chat.update': ['chat:write'],
  'conversations.history': HISTORY,
  'conversations.info': READ,
  'conversations.mark': MARK,
  'conversations.replies': HISTORY,
  'emoji.list': ['emoji:read'],
  'files.info': ['files:read'],
  'reactions.add': ['reactions:write'],
  'reactions.remove': ['reactions:write'],
  'search.messages': ['search:read'],
  'team.info': ['team:read'],
  'usergroups.list': ['usergroups:read'],
  'users.conversations': READ,
  'users.info': ['users:read'],
  'users.list': ['users:read'],
};

type ConversationEvent = (typeof CONVERSATION_EVENTS)[number];

const CONVERSATION_EVENT_SCOPES: Readonly<Record<ConversationEvent, readonly string[]>> = {
  channel_archive: ['channels:read'],
  channel_deleted: ['channels:read'],
  channel_left: ['channels:read'],
  channel_rename: ['channels:read'],
  channel_unarchive: ['channels:read'],
  group_archive: ['groups:read'],
  group_close: ['groups:read'],
  group_left: ['groups:read'],
  group_open: ['groups:read'],
  group_rename: ['groups:read'],
  group_unarchive: ['groups:read'],
  im_close: ['im:read'],
  im_created: ['im:read'],
  im_open: ['im:read'],
};

export const EVENT_SCOPES: Readonly<Record<string, readonly string[]>> = {
  'message.channels': ['channels:history'],
  'message.groups': ['groups:history'],
  'message.im': ['im:history'],
  'message.mpim': ['mpim:history'],
  reaction_added: ['reactions:read'],
  reaction_removed: ['reactions:read'],
  member_joined_channel: ['channels:read', 'groups:read', 'mpim:read'],
  member_left_channel: ['channels:read', 'groups:read'],
  user_change: ['users:read'],
  team_join: ['users:read'],
  emoji_changed: ['emoji:read'],
  subteam_created: ['usergroups:read'],
  subteam_updated: ['usergroups:read'],
  ...CONVERSATION_EVENT_SCOPES,
  tokens_revoked: [],
  app_uninstalled: [],
};
