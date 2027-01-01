import { z } from 'zod';

const SequenceSchema = z.number().int().nonnegative();

export const HermesReplyFrameSchema = z.object({
  id: z.number(),
  result: z.unknown().optional(),
  error: z
    .object({
      code: z.number(),
      message: z.string().nullish(),
      data: z.object({ reason: z.string().nullish() }).nullish().catch(null),
    })
    .nullish(),
});

export const HermesEventSchema = z.object({
  type: z.string().min(1),
  session_id: z.string().nullish(),
  seq: SequenceSchema.nullish(),
  replay_epoch: z.string().nullish(),
  execution_generation: z.number().nullish(),
  payload: z.record(z.string(), z.unknown()).nullish().catch(null),
});
export type HermesEvent = z.infer<typeof HermesEventSchema>;

export const HermesEventFrameSchema = z.object({
  method: z.literal('event'),
  params: HermesEventSchema,
});

export const HermesAskSchema = z.object({
  id: z.string().min(1),
  method: z.string().min(1),
  params: z.record(z.string(), z.unknown()).nullish().catch(null),
});
export type HermesAsk = z.infer<typeof HermesAskSchema>;

export type HermesIncoming =
  | { readonly kind: 'event'; readonly event: HermesEvent }
  | { readonly kind: 'ask'; readonly ask: HermesAsk };

export const incomingOf = (frame: unknown): HermesIncoming | null => {
  const event = HermesEventFrameSchema.safeParse(frame);
  if (event.success) {
    return { kind: 'event', event: event.data.params };
  }
  const ask = HermesAskSchema.safeParse(frame);
  return ask.success ? { kind: 'ask', ask: ask.data } : null;
};
