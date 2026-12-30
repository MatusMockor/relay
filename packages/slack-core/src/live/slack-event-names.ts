export const CONVERSATION_EVENTS = [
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
] as const;

export const isConversationEvent = (type: string): boolean =>
  CONVERSATION_EVENTS.some((name) => name === type);
