import type {
  AgentOverview,
  AgentRun,
  AgentRunState,
  AgentSourceSnapshot,
  DiscordCheck,
} from '@relay/shared';
import { isOutdated } from '../agents/outdated-runs';

export type DiscordCheckState = AgentRunState | 'unknown';

export interface JoinedDiscordCheck {
  readonly check: DiscordCheck;
  readonly run: AgentRun | null;
  readonly state: DiscordCheckState;
  readonly outdated: boolean;
}

const LAUNCHING_MS = 2 * 60_000;

export const t3SnapshotOf = (overview: AgentOverview): AgentSourceSnapshot | null =>
  overview.find(({ source }) => source === 't3') ?? null;

const runOf = (
  { outcome }: DiscordCheck,
  snapshot: AgentSourceSnapshot | null,
): AgentRun | null => {
  if (outcome.status === 'failed' || snapshot === null) {
    return null;
  }
  const id = `${outcome.environmentId}/${outcome.threadId}`;
  return snapshot.runs.find((run) => run.id === id) ?? null;
};

const isLaunching = ({ outcome, startedAt }: DiscordCheck, now: Date): boolean =>
  outcome.status === 'failed' &&
  outcome.reason === 'uncertain' &&
  now.getTime() - Date.parse(startedAt) < LAUNCHING_MS;

const isNewerThan = ({ startedAt }: DiscordCheck, { checkedAt }: AgentSourceSnapshot): boolean =>
  Date.parse(startedAt) > Date.parse(checkedAt);

const stateOf = (
  check: DiscordCheck,
  run: AgentRun | null,
  snapshot: AgentSourceSnapshot | null,
  now: Date,
): DiscordCheckState => {
  if (check.outcome.status === 'failed') {
    return isLaunching(check, now) ? 'working' : 'failed';
  }
  if (snapshot?.status !== 'ok') {
    return 'unknown';
  }
  if (run !== null) {
    return run.state;
  }
  return isNewerThan(check, snapshot) ? 'working' : 'unknown';
};

export const joinDiscordCheck = (
  check: DiscordCheck,
  overview: AgentOverview,
  now: Date,
): JoinedDiscordCheck => {
  const snapshot = t3SnapshotOf(overview);
  const run = runOf(check, snapshot);
  const state = stateOf(check, run, snapshot, now);
  return { check, run, state, outdated: state !== 'unknown' && run !== null && isOutdated(run) };
};
