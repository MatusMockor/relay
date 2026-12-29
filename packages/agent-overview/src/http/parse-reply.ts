import type { z } from 'zod';
import { AgentSourceError } from '../core/agent-source-error';

export const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const parseReply = <Schema extends z.ZodType>(
  payload: unknown,
  schema: Schema,
  service: string,
): z.output<Schema> => {
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new AgentSourceError('offline', `${service} poslal odpoveď, ktorej Relay nerozumie.`, {
      cause: parsed.error,
    });
  }
  return parsed.data;
};
