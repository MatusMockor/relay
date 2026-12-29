import { Routes } from '@discordjs/core';
import { z } from 'zod';
import { isInvalidToken } from '../gateway/gateway-failure';
import { DISCORD_API_URL, createGuardedRest } from '../rest/guarded-rest';
import { currentApplicationRoute } from '../rest/route-policy';

const ANSWER_WITHIN_MS = 20_000;
const INVISIBLE = /\p{C}/gu;

const IdSchema = z.string().regex(/^\d{17,20}$/);
const NameSchema = z.string().transform((name) => name.replace(INVISIBLE, '').trim());

const CurrentApplicationSchema = z.object({
  id: IdSchema,
  name: NameSchema,
  owner: z
    .object({ id: IdSchema, username: NameSchema, global_name: NameSchema.nullish() })
    .nullish(),
  team: z.object({ id: IdSchema, name: NameSchema }).nullish(),
  bot_public: z.boolean().optional(),
  flags: z.number().int().nonnegative().optional(),
  interactions_endpoint_url: z.string().nullish(),
  integration_types_config: z.record(z.string(), z.unknown()).nullish(),
});
export type CurrentApplication = z.infer<typeof CurrentApplicationSchema>;

export type CurrentApplicationResult =
  | { status: 'ok'; application: CurrentApplication }
  | { status: 'invalid-token' | 'unreachable' | 'unexpected-response' };

const describeFailure = (error: unknown): CurrentApplicationResult => {
  if (isInvalidToken(error)) {
    return { status: 'invalid-token' };
  }
  return { status: 'unreachable' };
};

const parseApplication = (response: unknown): CurrentApplicationResult => {
  const parsed = CurrentApplicationSchema.safeParse(response);
  if (!parsed.success) {
    return { status: 'unexpected-response' };
  }
  return { status: 'ok', application: parsed.data };
};

export const readCurrentApplication = (
  token: string,
  apiUrl: string = DISCORD_API_URL,
): Promise<CurrentApplicationResult> => {
  const rest = createGuardedRest({ token, apiUrl, policy: currentApplicationRoute });
  return rest
    .get(Routes.currentApplication(), { signal: AbortSignal.timeout(ANSWER_WITHIN_MS) })
    .then(parseApplication, describeFailure);
};
