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

export const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export const parseRpcReply = (text: string, id: number): RpcReply | null => {
  const reply = RpcReplySchema.safeParse(parseJson(text));
  return reply.success && reply.data.id === id ? reply.data : null;
};

export const toolResultText = (result: ToolResult): string =>
  result.content.map((part) => part.text ?? '').join('');

export const toolResultValue = (result: ToolResult): unknown =>
  result.structuredContent ?? parseJson(toolResultText(result));
