import type { z } from 'zod';
import { defineTool, type Tool, type ToolDefinition } from '../tools/tool-definition';
import type { ChatToolBackend } from './chat-tool-backend';

export type ChatToolName =
  | 'list_chat_conversations'
  | 'get_chat_messages'
  | 'get_chat_thread'
  | 'search_chat';

export type ChatTool = Tool<ChatToolBackend, ChatToolName>;

export const defineChatTool = <Shape extends z.ZodRawShape>(
  definition: Omit<ToolDefinition<ChatToolBackend, ChatToolName, Shape>, 'readOnly'>,
): ChatTool => defineTool({ ...definition, readOnly: true });
