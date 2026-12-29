export const MAIL_MCP_SERVER_NAME = 'mail';

export const MAIL_READ_TOOLS = [
  'search_threads',
  'list_folder',
  'get_thread',
  'list_tasks',
  'list_events',
  'get_thread_events',
] as const;
export const MAIL_WRITE_TOOLS = ['create_task', 'create_draft'] as const;

export const CHAT_READ_TOOLS = [
  'list_chat_conversations',
  'get_chat_messages',
  'get_chat_thread',
  'search_chat',
] as const;

export type MailToolName = (typeof MAIL_READ_TOOLS)[number] | (typeof MAIL_WRITE_TOOLS)[number];
export type ChatToolName = (typeof CHAT_READ_TOOLS)[number];
export type AgentToolName = MailToolName | ChatToolName;
