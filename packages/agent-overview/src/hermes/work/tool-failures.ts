import { z } from 'zod';
import { parseJson } from '../../http/parse-reply';
import type { HermesEvent } from './hermes-work-frames';
import { toolItemId } from './work-items';

const FinishedToolSchema = z.object({
  tool_id: z.string().min(1),
  is_error: z.boolean().nullish(),
});

const ResultSchema = z.object({
  success: z.boolean().nullish().catch(null),
  error: z.string().nullish().catch(null),
});

export const isFailedResult = (content: unknown): boolean => {
  const { data } = ResultSchema.safeParse(typeof content === 'string' ? parseJson(content) : null);
  return data?.success === false || (data?.success !== true && Boolean(data?.error));
};

export class ToolFailures {
  private readonly ids = new Set<string>();

  has(id: string): boolean {
    return this.ids.has(id);
  }

  note({ type, payload }: HermesEvent): void {
    const { data } = FinishedToolSchema.safeParse(payload);
    if (type !== 'tool.complete' || data === undefined) {
      return;
    }
    const id = toolItemId(data.tool_id);
    if (data.is_error === true) {
      this.ids.add(id);
      return;
    }
    this.ids.delete(id);
  }
}
