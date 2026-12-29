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
  team_id: z.string().nullish().catch(null),
  event: z.looseObject({ type: z.string() }),
  authorizations: z
    .array(z.object({ user_id: z.string().nullish(), team_id: z.string().nullish() }))
    .nullish()
    .catch(null),
});

const RateLimitedSchema = z.object({
  type: z.literal('app_rate_limited'),
  team_id: z.string().nullish().catch(null),
});

export type SlackRawEvent = z.output<typeof EventCallbackSchema>['event'];

export type SocketFrame =
  | { readonly kind: 'hello' }
  | { readonly kind: 'disconnect'; readonly reason: string }
  | { readonly kind: 'envelope'; readonly envelopeId: string; readonly payload: unknown }
  | { readonly kind: 'unknown' };

export interface SocketViewer {
  readonly memberId: string;
  readonly workspaceId: string;
}

export interface SocketEvent {
  readonly kind: 'event';
  readonly id: string;
  readonly event: SlackRawEvent;
  readonly workspaceId: string | null;
  readonly viewers: readonly SocketViewer[];
}

export type SocketPayload =
  | SocketEvent
  | { readonly kind: 'overflow'; readonly workspaceId: string | null }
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
  const limited = RateLimitedSchema.safeParse(payload);
  if (limited.success) {
    return { kind: 'overflow', workspaceId: limited.data.team_id ?? null };
  }
  const callback = EventCallbackSchema.safeParse(payload);
  if (!callback.success) {
    return { kind: 'ignored' };
  }
  const { event_id: id, event, team_id: workspaceId, authorizations } = callback.data;
  const viewers = (authorizations ?? []).flatMap(({ user_id: memberId, team_id: teamId }) =>
    memberId == null || teamId == null ? [] : [{ memberId, workspaceId: teamId }],
  );
  return { kind: 'event', id, event, workspaceId: workspaceId ?? null, viewers };
};
