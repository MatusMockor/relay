import { ComponentType, InteractionResponseType, MessageFlags } from '@discordjs/core';
import { z } from 'zod';

export interface OutgoingRequest {
  method: string;
  path: string;
  body: unknown;
}

export type RoutePolicy = (request: OutgoingRequest) => boolean;

const INTERACTION_CALLBACK = /^\/interactions\/\d+\/[^/?#]+\/callback$/;

const EphemeralFlagsSchema = z
  .number()
  .int()
  .refine((flags) => (flags & MessageFlags.Ephemeral) !== 0);

const PathModalSchema = z.strictObject({
  custom_id: z.string().regex(/^pick:[A-Za-z0-9_-]{16}:\d{1,9}:add-path-entered$/),
  title: z.string(),
  components: z
    .array(
      z.strictObject({
        type: z.literal(ComponentType.Label),
        label: z.string(),
        component: z.object({ type: z.literal(ComponentType.TextInput) }),
      }),
    )
    .length(1),
});

const PrivateCallbackSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal(InteractionResponseType.ChannelMessageWithSource),
    data: z.object({ flags: EphemeralFlagsSchema }),
  }),
  z.object({
    type: z.literal(InteractionResponseType.DeferredChannelMessageWithSource),
    data: z.object({ flags: EphemeralFlagsSchema }),
  }),
  z.object({ type: z.literal(InteractionResponseType.DeferredMessageUpdate) }),
  z.object({ type: z.literal(InteractionResponseType.UpdateMessage) }),
  z.object({ type: z.literal(InteractionResponseType.Modal), data: PathModalSchema }),
]);

const parseJson = (body: unknown): unknown => {
  if (typeof body !== 'string') {
    return null;
  }
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
};

const isPrivateCallback = ({ method, path, body }: OutgoingRequest): boolean =>
  method === 'POST' &&
  INTERACTION_CALLBACK.test(path) &&
  PrivateCallbackSchema.safeParse(parseJson(body)).success;

export const interactionRoutes = (applicationId: string): RoutePolicy => {
  const ownResponse = new RegExp(`^/webhooks/${applicationId}/[^/?#]+/messages/@original$`);
  const commands = `/applications/${applicationId}/commands`;
  return (request) => {
    if (request.method === 'PUT') {
      return request.path === commands;
    }
    if (request.method === 'PATCH') {
      return ownResponse.test(request.path);
    }
    return isPrivateCallback(request);
  };
};

export const currentApplicationRoute: RoutePolicy = ({ method, path }) =>
  method === 'GET' && path === '/applications/@me';

export const gatewayDiscoveryRoute: RoutePolicy = ({ method, path }) =>
  method === 'GET' && path === '/gateway/bot';
