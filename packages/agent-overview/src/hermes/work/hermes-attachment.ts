import type { HermesWorkRef } from '@relay/shared/domain';
import { z } from 'zod';
import { HermesEventSchema, type HermesEvent } from './hermes-work-frames';
import type { HermesCaller } from './hermes-work-socket';
import {
  HermesAskEntrySchema,
  type HermesSnapshot,
  HermesSnapshotSchema,
  type HermesWorkSession,
  HermesWorkSessionsSchema,
} from './hermes-work-schemas';

const LOOKBACKS = [500, 100, 0];
const QUERY_LIMIT = 200;

const ReplaySchema = z.object({
  events: z.array(HermesEventSchema),
  latest_seq: z.number().int().nonnegative(),
  replay_epoch: z.string(),
  snapshot_required: z.boolean(),
  open_requests: z.array(HermesAskEntrySchema).nullish(),
});
type Replay = z.infer<typeof ReplaySchema>;

export interface EventPosition {
  readonly epoch: string;
  readonly sequence: number;
}

export interface HermesPlace {
  readonly session: HermesWorkSession | null;
  readonly liveId: string | null;
  readonly status: string | null;
}

export interface HermesAttached {
  readonly snapshot: HermesSnapshot;
  readonly events: readonly HermesEvent[];
  readonly isContinued: boolean;
}

const idsOf = (session: HermesWorkSession): (string | null | undefined)[] => [
  session.id,
  session.session_id,
  session.resolved_id,
];

const withId = (sessions: readonly HermesWorkSession[], sessionId: string) =>
  sessions.find((session) => idsOf(session).includes(sessionId)) ?? null;

export const locate = async (caller: HermesCaller, ref: HermesWorkRef): Promise<HermesPlace> => {
  const { profile, sessionId } = ref;
  const [active, stored] = await Promise.all([
    caller.call('session.active_list', { profile }, HermesWorkSessionsSchema),
    caller.call(
      'session.list',
      {
        profile,
        scope: 'stored',
        picker: true,
        include_hidden: true,
        query: sessionId.slice(0, QUERY_LIMIT),
        limit: 10,
      },
      HermesWorkSessionsSchema,
    ),
  ]);
  const listed = withId(stored.sessions, sessionId);
  const known = [sessionId, ...(listed === null ? [] : idsOf(listed))];
  const live = active.sessions.find(({ id }) => known.includes(id)) ?? null;
  return { session: listed ?? live, liveId: live?.id ?? null, status: live?.status ?? null };
};

export const eventsSince = (
  caller: HermesCaller,
  { profile }: HermesWorkRef,
  sessionId: string,
  position: EventPosition | null,
): Promise<Replay> =>
  caller.call(
    'session.events.since',
    {
      session_id: sessionId,
      profile,
      last_sequence: position?.sequence ?? 0,
      ...(position === null ? {} : { replay_epoch: position.epoch }),
    },
    ReplaySchema,
  );

export const lookBack = async (
  caller: HermesCaller,
  ref: HermesWorkRef,
  sessionId: string,
  from: EventPosition | null,
  distances: readonly number[] = LOOKBACKS,
): Promise<{ replay: Replay; isContinued: boolean }> => {
  const first = await eventsSince(caller, ref, sessionId, from);
  if (from !== null && !first.snapshot_required) {
    return { replay: first, isContinued: true };
  }
  const { replay_epoch: epoch, latest_seq: latest } = first;
  let replay = first;
  for (const distance of distances) {
    const sequence = Math.max(0, latest - distance);
    replay = await eventsSince(caller, ref, sessionId, { epoch, sequence });
    if (!replay.snapshot_required) {
      return { replay, isContinued: false };
    }
  }
  return { replay, isContinued: false };
};

export const resumeConversation = (
  caller: HermesCaller,
  { profile }: HermesWorkRef,
  sessionId: string,
): Promise<HermesSnapshot> =>
  caller.call(
    'session.resume',
    { session_id: sessionId, profile, omit_messages: true },
    HermesSnapshotSchema,
  );

export const attachQuietly = async (
  caller: HermesCaller,
  ref: HermesWorkRef,
  liveId: string,
  from: EventPosition | null,
): Promise<HermesAttached> => {
  const { replay, isContinued } = await lookBack(caller, ref, liveId, from);
  const snapshot = await resumeConversation(caller, ref, liveId);
  if (snapshot.last_sequence <= replay.latest_seq) {
    return { snapshot, events: replay.events, isContinued };
  }
  const missed = await eventsSince(caller, ref, snapshot.session_id, {
    epoch: replay.replay_epoch,
    sequence: replay.latest_seq,
  });
  return missed.snapshot_required
    ? { snapshot, events: [], isContinued: false }
    : { snapshot, events: [...replay.events, ...missed.events], isContinued };
};

export const attachForWrite = async (
  caller: HermesCaller,
  ref: HermesWorkRef,
): Promise<HermesSnapshot> => {
  const { liveId } = await locate(caller, ref);
  if (liveId === null) {
    return resumeConversation(caller, ref, ref.sessionId);
  }
  const { replay_epoch: epoch, latest_seq: sequence } = await eventsSince(
    caller,
    ref,
    liveId,
    null,
  );
  await eventsSince(caller, ref, liveId, { epoch, sequence });
  return resumeConversation(caller, ref, liveId);
};

export const detachConversation = async (
  caller: HermesCaller,
  { profile }: HermesWorkRef,
  { session_id, subscription_id }: HermesSnapshot,
): Promise<void> => {
  await caller.call(
    'session.detach',
    { session_id, subscription_id, profile },
    z.object({ detached: z.boolean().nullish() }),
  );
};
