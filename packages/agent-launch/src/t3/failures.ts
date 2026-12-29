import { z } from 'zod';
import { T3ClientError, type T3ToolFailureCode } from '../ports';
import { parseFailureText } from './mcp-wire';

const TOOL_FAILURE_CODES = [
  'capability_denied',
  'parent_not_active',
  'provider_unavailable',
  'model_unavailable',
  'runtime_mode_escalation_denied',
  'interaction_mode_escalation_denied',
  'task_not_found',
  'task_not_cancellable',
  'thread_not_found',
  'run_not_found',
  'thread_not_sendable',
  'thread_not_interruptible',
  'invalid_request',
  'orchestration_error',
  'thread_credential_required',
  'target_required',
] as const satisfies readonly T3ToolFailureCode[];

const ToolFailureSchema = z.object({
  code: z.enum(TOOL_FAILURE_CODES).nullable().catch(null),
  message: z.string(),
});

export const signInRequired = (message = 'T3 Code needs a new sign-in.'): T3ClientError =>
  new T3ClientError({ kind: 'sign-in-required' }, message);

export const replyLost = (message: string, cause?: unknown): T3ClientError =>
  new T3ClientError({ kind: 'reply-lost' }, message, { cause });

export const toolFailure = (text: string): T3ClientError => {
  const parsed = ToolFailureSchema.safeParse(parseFailureText(text));
  if (!parsed.success) {
    return new T3ClientError({ kind: 'tool', code: null }, text || 'T3 Code refused the call.');
  }
  return new T3ClientError({ kind: 'tool', code: parsed.data.code }, parsed.data.message);
};
