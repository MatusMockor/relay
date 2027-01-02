import type { PaperclipClient } from './paperclip-client';
import { isClosedIssue } from './paperclip-endings';
import { type ClosedIssues, findClosedIssues, readOpenIssues } from './paperclip-issue-lookup';
import type { PaperclipIssue } from './paperclip-schemas';

export const ISSUES_FULL_INTERVAL_MS = 5 * 60_000;
const RECENT_LIMIT = 100;

type IssuesById = ReadonlyMap<string, PaperclipIssue>;

export interface IssueReading {
  readonly issues: readonly PaperclipIssue[];
  readonly unresolved: ReadonlySet<string>;
}

interface KnownIssues {
  readonly byId: IssuesById;
  readonly absent: ReadonlySet<string>;
  readonly unreached: ReadonlySet<string>;
  readonly fullyReadAt: number;
}

interface Wanted {
  readonly client: PaperclipClient;
  readonly companyId: string;
  readonly ids: readonly string[];
}

interface Settled {
  readonly byId: IssuesById;
  readonly unknown: readonly string[];
  readonly unresolved: readonly string[];
  readonly coverage: ClosedIssues['coverage'];
}

const byIdOf = (...lists: readonly Iterable<PaperclipIssue>[]): IssuesById =>
  new Map(lists.flatMap((list) => [...list]).map((issue) => [issue.id, issue]));

const meetsKnown = (recent: readonly PaperclipIssue[], known: IssuesById): boolean =>
  recent.length < RECENT_LIMIT ||
  recent.some(({ id, updatedAt }) => known.get(id)?.updatedAt === updatedAt);

const isSettled = (id: string, open: ReadonlySet<string>, byId: IssuesById): boolean =>
  open.has(id) || isClosedIssue(byId.get(id)?.status);

const withoutUnreached = ({ byId, unreached }: KnownIssues): IssuesById =>
  new Map([...byId].filter(([id]) => !unreached.has(id)));

const settle = async (
  { client, companyId, ids }: Wanted,
  open: readonly PaperclipIssue[],
  known: IssuesById,
  absent: ReadonlySet<string>,
): Promise<Settled> => {
  const seen = new Set(open.map(({ id }) => id));
  const byId = byIdOf(known.values(), open);
  const unsure = ids.filter((id) => !absent.has(id) && !isSettled(id, seen, byId));
  if (unsure.length === 0) {
    return { byId, unknown: [], unresolved: [], coverage: 'full' };
  }
  const isDeep = unsure.some((id) => !byId.has(id));
  const { issues, coverage } = await findClosedIssues(client, companyId, unsure, isDeep);
  const settled = byIdOf(byId.values(), issues);
  return {
    byId: settled,
    unknown: unsure.filter((id) => !settled.has(id)),
    unresolved: coverage === 'full' ? [] : unsure.filter((id) => !isSettled(id, seen, settled)),
    coverage,
  };
};

export class PaperclipIssueBook {
  private readonly known = new Map<string, KnownIssues>();

  async read(
    client: PaperclipClient,
    companyId: string,
    ids: readonly string[],
    now: Date,
  ): Promise<IssueReading> {
    if (ids.length === 0) {
      return { issues: [], unresolved: new Set() };
    }
    const wanted: Wanted = { client, companyId, ids: [...new Set(ids)] };
    const known = this.known.get(companyId);
    if (known === undefined || now.getTime() - known.fullyReadAt >= ISSUES_FULL_INTERVAL_MS) {
      return this.readFully(wanted, now);
    }
    const recent = await client.openIssues(companyId, RECENT_LIMIT);
    if (!meetsKnown(recent, known.byId)) {
      return this.readFully(wanted, now);
    }
    const { unknown, unresolved, coverage, ...settled } = await settle(
      wanted,
      recent,
      withoutUnreached(known),
      known.absent,
    );
    const byId = byIdOf(known.byId.values(), settled.byId.values());
    const isCertain = coverage !== 'failed';
    const isEveryOpenRead = recent.length < RECENT_LIMIT;
    if (unknown.length > 0 && isCertain && !isEveryOpenRead) {
      return this.readFully(wanted, now);
    }
    const absent = isCertain ? new Set([...known.absent, ...unknown]) : known.absent;
    const missing = new Set(coverage === 'full' ? unknown : []);
    const unreached = new Set(
      [...known.unreached, ...unknown].filter(
        (id) => !missing.has(id) && !isClosedIssue(byId.get(id)?.status),
      ),
    );
    this.known.set(companyId, { ...known, byId, absent, unreached });
    const open = new Set(recent.map(({ id }) => id));
    const unsure = [...unreached, ...(isEveryOpenRead ? unresolved : unknown)];
    return {
      issues: [...byId.values()],
      unresolved: new Set(unsure.filter((id) => !isSettled(id, open, byId))),
    };
  }

  keepOnly(companyIds: ReadonlySet<string>): void {
    [...this.known.keys()]
      .filter((companyId) => !companyIds.has(companyId))
      .forEach((companyId) => {
        this.known.delete(companyId);
      });
  }

  private async readFully(wanted: Wanted, now: Date): Promise<IssueReading> {
    const { client, companyId, ids } = wanted;
    const before = this.known.get(companyId)?.byId ?? new Map<string, PaperclipIssue>();
    const open = await readOpenIssues(client, companyId, ids);
    const { byId, unknown, coverage } = await settle(wanted, open, new Map(), new Set());
    const remembered = unknown.flatMap((id) => before.get(id) ?? []);
    const result = coverage === 'full' ? byId : byIdOf(byId.values(), remembered);
    const absent = new Set(coverage === 'failed' ? [] : unknown);
    const unresolved = new Set(
      unknown.filter((id) => coverage !== 'full' && !isClosedIssue(result.get(id)?.status)),
    );
    this.known.set(companyId, {
      byId: result,
      absent,
      unreached: unresolved,
      fullyReadAt: now.getTime(),
    });
    return { issues: [...result.values()], unresolved };
  }
}
