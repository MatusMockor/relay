import { z } from 'zod';

const HelloSchema = z.object({ type: z.literal('hello') });

const DisconnectSchema = z.object({ type: z.literal('disconnect'), reason: z.string().nullish() });

const EnvelopeSchema = z.object({
  envelope_id: z.string().min(1),
  type: z.string(),
  payload: z.unknown(),
});

const EventCallbackSchema = z.object({
  type: z.literal('event_callback'),
  event_id: z.string().min(1),
  event: z.looseObject({ type: z.string() }),
  authorizations: z
    .array(z.object({ user_id: z.string().nullish() }))
    .nullish()
    .catch(null),
});

const RateLimitedSchema = z.object({ type: z.literal('app_rate_limited') });

export type SlackRawEvent = z.output<typeof EventCallbackSchema>['event'];

export type SocketFrame =
  | { readonly kind: 'hello' }
  | { readonly kind: 'disconnect'; readonly reason: string }
  | { readonly kind: 'envelope'; readonly envelopeId: string; readonly payload: unknown }
  | { readonly kind: 'unknown' };

export type SocketPayload =
  | {
      readonly kind: 'event';
      readonly id: string;
      readonly event: SlackRawEvent;
      readonly viewerIds: readonly string[];
    }
  | { readonly kind: 'overflow' }
  | { readonly kind: 'ignored' };

const parseJson = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const readFrame = (raw: string): SocketFrame => {
  const json = parseJson(raw);
  if (HelloSchema.safeParse(json).success) {
    return { kind: 'hello' };
  }
  const disconnect = DisconnectSchema.safeParse(json);
  if (disconnect.success) {
    return { kind: 'disconnect', reason: disconnect.data.reason ?? '' };
  }
  const envelope = EnvelopeSchema.safeParse(json);
  if (!envelope.success) {
    return { kind: 'unknown' };
  }
  return {
    kind: 'envelope',
    envelopeId: envelope.data.envelope_id,
    payload: envelope.data.payload,
  };
};

export const readPayload = (payload: unknown): SocketPayload => {
  if (RateLimitedSchema.safeParse(payload).success) {
    return { kind: 'overflow' };
  }
  const callback = EventCallbackSchema.safeParse(payload);
  if (!callback.success) {
    return { kind: 'ignored' };
  }
  const { event_id: id, event, authorizations } = callback.data;
  const viewerIds = (authorizations ?? []).flatMap(({ user_id: viewer }) => viewer ?? []);
  return { kind: 'event', id, event, viewerIds };
};
