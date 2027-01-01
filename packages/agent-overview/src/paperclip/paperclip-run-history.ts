import { AgentSourceError } from '../core/agent-source-error';
import { FAILED_WINDOW_MS } from '../core/shown-window';
import type { PaperclipClient } from './paperclip-client';
import { LIVE_STATUSES, type PaperclipFinishedRun } from './paperclip-schemas';

export const FULL_READ_INTERVAL_MS = 5 * 60_000;
export const FULL_LIMIT = 1_000;
export const RECENT_LIMIT = 100;
const MAX_SINGLE_READS = 20;

export interface PaperclipHistory {
  readonly runs: readonly PaperclipFinishedRun[];
  readonly isComplete: boolean;
}

interface KnownHistory extends PaperclipHistory {
  readonly fullyReadAt: number;
  readonly followed: ReadonlySet<string>;
}

const coversWindow = (runs: readonly PaperclipFinishedRun[], limit: number, now: Date): boolean => {
  const oldest = runs.at(-1);
  return (
    oldest === undefined ||
    runs.length < limit ||
    Date.parse(oldest.createdAt) < now.getTime() - FAILED_WINDOW_MS
  );
};

const currentRun = async (
  client: PaperclipClient,
  runId: string,
): Promise<PaperclipFinishedRun | null> => {
  try {
    return await client.run(runId);
  } catch (error) {
    if (error instanceof AgentSourceError) {
      return null;
    }
    throw error;
  }
};

export class PaperclipRunHistory {
  private readonly known = new Map<string, KnownHistory>();

  async read(client: PaperclipClient, companyId: string, now: Date): Promise<PaperclipHistory> {
    const known = this.known.get(companyId);
    if (known === undefined || now.getTime() - known.fullyReadAt >= FULL_READ_INTERVAL_MS) {
      return this.readFully(client, companyId, now);
    }
    const recent = await client.newestRuns(companyId, RECENT_LIMIT);
    const byId = new Map(known.runs.map((run) => [run.id, run]));
    if (!coversWindow(recent, RECENT_LIMIT, now) && !recent.some(({ id }) => byId.has(id))) {
      return this.readFully(client, companyId, now);
    }
    recent.forEach((run) => {
      byId.set(run.id, run);
    });
    return this.remember(companyId, { ...known, runs: [...byId.values()] });
  }

  async follow(
    client: PaperclipClient,
    companyId: string,
    live: readonly { readonly id: string }[],
  ): Promise<readonly PaperclipFinishedRun[]> {
    const known = this.known.get(companyId);
    if (known === undefined) {
      return [];
    }
    const liveIds = new Set(live.map(({ id }) => id));
    const byId = new Map(known.runs.map((run) => [run.id, run]));
    const gone = [...known.followed].filter((id) => {
      const status = byId.get(id)?.status;
      return !liveIds.has(id) && (status === undefined || LIVE_STATUSES.has(status));
    });
    const answers = await Promise.all(
      gone.slice(0, MAX_SINGLE_READS).map((id) => currentRun(client, id)),
    );
    const current = answers.filter((run) => run !== null);
    current.forEach((run) => {
      byId.set(run.id, run);
    });
    const unfinished = current.filter(({ status }) => LIVE_STATUSES.has(status));
    const runs = [...byId.values()];
    this.known.set(companyId, {
      ...known,
      runs,
      followed: new Set([
        ...liveIds,
        ...gone.slice(MAX_SINGLE_READS),
        ...unfinished.map(({ id }) => id),
      ]),
    });
    return runs;
  }

  keepOnly(companyIds: ReadonlySet<string>): void {
    [...this.known.keys()]
      .filter((companyId) => !companyIds.has(companyId))
      .forEach((companyId) => {
        this.known.delete(companyId);
      });
  }

  private async readFully(
    client: PaperclipClient,
    companyId: string,
    now: Date,
  ): Promise<PaperclipHistory> {
    const runs = await client.newestRuns(companyId, FULL_LIMIT);
    return this.remember(companyId, {
      runs,
      isComplete: coversWindow(runs, FULL_LIMIT, now),
      fullyReadAt: now.getTime(),
      followed: this.known.get(companyId)?.followed ?? new Set(),
    });
  }

  private remember(companyId: string, history: KnownHistory): KnownHistory {
    this.known.set(companyId, history);
    return history;
  }
}
