import { FAILED_WINDOW_MS } from '../core/shown-window';
import type { PaperclipClient } from './paperclip-client';
import { isOpenStatus, lookUpRuns } from './paperclip-run-lookup';
import type { PaperclipFinishedRun } from './paperclip-schemas';

export const FULL_READ_INTERVAL_MS = 5 * 60_000;
export const FULL_LIMIT = 1_000;
export const RECENT_LIMIT = 100;

export interface PaperclipHistory {
  readonly runs: readonly PaperclipFinishedRun[];
  readonly isComplete: boolean;
}

interface KnownHistory extends PaperclipHistory {
  readonly fullyReadAt: number;
  readonly followed: ReadonlySet<string>;
  readonly outcomes: readonly PaperclipFinishedRun[];
}

const coversWindow = (runs: readonly PaperclipFinishedRun[], limit: number, now: Date): boolean => {
  const oldest = runs.at(-1);
  return (
    oldest === undefined ||
    runs.length < limit ||
    Date.parse(oldest.createdAt) < now.getTime() - FAILED_WINDOW_MS
  );
};

const isVisible = ({ finishedAt, createdAt }: PaperclipFinishedRun, now: Date): boolean =>
  now.getTime() - Date.parse(finishedAt ?? createdAt) <= FAILED_WINDOW_MS;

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
      return !liveIds.has(id) && (status === undefined || isOpenStatus(status));
    });
    const lookups = await lookUpRuns(client, gone);
    const found = lookups.flatMap(({ run }) => (run === null ? [] : [run]));
    found.forEach((run) => {
      byId.set(run.id, run);
    });
    const open = lookups.filter(({ isOpen }) => isOpen).map(({ id }) => id);
    return this.remember(companyId, {
      ...known,
      runs: [...byId.values()],
      followed: new Set([...liveIds, ...open]),
      outcomes: [...known.outcomes, ...found.filter(({ status }) => !isOpenStatus(status))],
    }).runs;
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
    const known = this.known.get(companyId);
    const listed = new Set(runs.map(({ id }) => id));
    const outcomes = (known?.outcomes ?? []).filter(
      (run) => !listed.has(run.id) && isVisible(run, now),
    );
    return this.remember(companyId, {
      runs: [...runs, ...outcomes],
      isComplete: coversWindow(runs, FULL_LIMIT, now),
      fullyReadAt: now.getTime(),
      followed: known?.followed ?? new Set(),
      outcomes,
    });
  }

  private remember(companyId: string, history: KnownHistory): KnownHistory {
    this.known.set(companyId, history);
    return history;
  }
}
