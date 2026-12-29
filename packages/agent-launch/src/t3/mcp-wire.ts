import { z } from 'zod';

const RpcReplySchema = z.object({
  id: z.union([z.number(), z.string(), z.null()]).optional(),
  result: z.unknown().optional(),
  error: z.object({ code: z.number(), message: z.string() }).optional(),
});
export type RpcReply = z.infer<typeof RpcReplySchema>;

export const ToolResultSchema = z.object({
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })).default([]),
  structuredContent: z.unknown().optional(),
  isError: z.boolean().optional(),
});
export type ToolResult = z.infer<typeof ToolResultSchema>;

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const eventData = (event: string): string =>
  event
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice('data:'.length).trimStart())
    .join('\n');

const messagesIn = (contentType: string | null, body: string): string[] => {
  if (contentType?.includes('text/event-stream') !== true) {
    return [body];
  }
  return body.split(/\r?\n\r?\n/).map(eventData);
};

export const readRpcReply = (
  contentType: string | null,
  body: string,
  id: number,
): RpcReply | null => {
  for (const message of messagesIn(contentType, body)) {
    const reply = RpcReplySchema.safeParse(parseJson(message));
    if (reply.success && reply.data.id === id) {
      return reply.data;
    }
  }
  return null;
};

export const toolResultText = (result: ToolResult): string =>
  result.content.map((part) => part.text ?? '').join('');

export const toolResultValue = (result: ToolResult): unknown =>
  result.structuredContent ?? parseJson(toolResultText(result));

export const parseFailureText = (text: string): unknown => parseJson(text);
