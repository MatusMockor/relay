import type { z } from 'zod';
import type { MailToolBackend } from '../backend/mail-tool-backend';
import { defineTool, type Tool, type ToolDefinition } from './tool-definition';

export { ToolInputError } from './tool-definition';

export type MailToolName =
  | 'search_threads'
  | 'list_folder'
  | 'get_thread'
  | 'list_tasks'
  | 'list_events'
  | 'get_thread_events'
  | 'create_task'
  | 'create_draft';

export type MailTool = Tool<MailToolBackend, MailToolName>;

export const defineMailTool = <Shape extends z.ZodRawShape>(
  definition: ToolDefinition<MailToolBackend, MailToolName, Shape>,
): MailTool => defineTool(definition);
