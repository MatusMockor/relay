import type { ChatTool } from './chat-tool';
import { getChatMessagesTool } from './tools/get-chat-messages';
import { getChatThreadTool } from './tools/get-chat-thread';
import { listChatConversationsTool } from './tools/list-chat-conversations';
import { searchChatTool } from './tools/search-chat';

export const CHAT_TOOLS: readonly ChatTool[] = [
  listChatConversationsTool,
  getChatMessagesTool,
  getChatThreadTool,
  searchChatTool,
];
