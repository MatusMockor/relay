import {
  type AgentWorkHit,
  type AgentWorkSearch,
  type HermesWorkTarget,
  MAX_AGENT_WORK_HITS,
} from '@relay/shared/domain';
import { AgentSourceError } from '../../core/agent-source-error';
import { titleOf } from '../../core/text';
import { toIso } from '../../core/timestamp';
import { type HermesListedSession, HermesSessionListSchema } from '../hermes-schemas';
import { readProfiles } from './hermes-profiles';
import type { HermesSessionWriter } from './hermes-session-writer';
import type { HermesCaller } from './hermes-work-socket';
import { ownPreview } from './own-message';

const LIVE_LIMIT = 200;
const STORED_LIMIT = 50;

interface Failed {
  readonly failure: AgentSourceError;
}

type Found = AgentWorkSearch | Failed;

const hasText = ({ id, title }: HermesListedSession, query: string): boolean =>
  [id, title ?? ''].some((text) => text.toLowerCase().includes(query.toLowerCase()));

const hitOf = (
  session: HermesListedSession,
  { profile, label }: HermesWorkTarget,
): AgentWorkHit => ({
  ref: { source: 'hermes', profile, sessionId: session.id },
  title: titleOf(session.title, ownPreview(session.preview)),
  place: label,
  code: null,
  at: toIso((session.last_active_at ?? session.started_at) * 1000),
  state: session.running === true ? 'working' : null,
});

const newestFirst = (left: AgentWorkHit, right: AgentWorkHit): number =>
  Date.parse(right.at ?? '') - Date.parse(left.at ?? '');

const isFailure = (found: Found): found is Failed => 'failure' in found;

const isRead = (found: Found): found is AgentWorkSearch => !isFailure(found);

const searchProfile = async (
  caller: HermesCaller,
  target: HermesWorkTarget,
  query: string,
): Promise<AgentWorkSearch> => {
  const list = (params: Readonly<Record<string, unknown>>) =>
    caller.call(
      'session.list',
      { profile: target.profile, picker: true, ...params },
      HermesSessionListSchema,
    );
  const [stored, live] = await Promise.all([
    list({ scope: 'stored', query, limit: STORED_LIMIT }),
    list({ scope: 'live', limit: LIVE_LIMIT }),
  ]);
  const sessions = new Map(
    [...stored.sessions, ...live.sessions.filter((session) => hasText(session, query))].map(
      (session) => [session.id, session],
    ),
  );
  return {
    hits: [...sessions.values()].map((session) => hitOf(session, target)),
    complete: !stored.next_cursor && live.sessions.length < LIVE_LIMIT,
  };
};

export class HermesSearch {
  constructor(private readonly sessions: HermesSessionWriter) {}

  search(text: string, signal: AbortSignal): Promise<AgentWorkSearch> {
    const query = text.trim();
    return this.sessions.connected(signal, async (caller) => {
      const targets = await readProfiles(caller);
      const found = await Promise.all(
        targets.map((target) =>
          searchProfile(caller, target, query).catch((failure: unknown): Found => {
            if (failure instanceof AgentSourceError) {
              return { failure };
            }
            throw failure;
          }),
        ),
      );
      return this.merged(found);
    });
  }

  private merged(found: readonly Found[]): AgentWorkSearch {
    const failures = found.filter(isFailure);
    const [first] = failures;
    if (first !== undefined && failures.length === found.length) {
      throw first.failure;
    }
    const read = found.filter(isRead);
    const hits = read.flatMap((one) => one.hits).sort(newestFirst);
    return {
      hits: hits.slice(0, MAX_AGENT_WORK_HITS),
      complete:
        failures.length === 0 &&
        hits.length <= MAX_AGENT_WORK_HITS &&
        read.every(({ complete }) => complete),
    };
  }
}
