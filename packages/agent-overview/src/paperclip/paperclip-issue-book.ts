import type { PaperclipClient } from './paperclip-client';
import type { PaperclipIssue } from './paperclip-schemas';

export const ISSUES_FULL_INTERVAL_MS = 5 * 60_000;
const FULL_LIMIT = 1_000;
const RECENT_LIMIT = 100;
const MAX_PAGES = 5;

interface KnownIssues {
  readonly byId: ReadonlyMap<string, PaperclipIssue>;
  readonly absent: ReadonlySet<string>;
  readonly fullyReadAt: number;
}

const meetsKnown = (
  recent: readonly PaperclipIssue[],
  known: ReadonlyMap<string, PaperclipIssue>,
): boolean =>
  recent.length < RECENT_LIMIT ||
  recent.some(({ id, updatedAt }) => known.get(id)?.updatedAt === updatedAt);

export class PaperclipIssueBook {
  private readonly known = new Map<string, KnownIssues>();

  async read(
    client: PaperclipClient,
    companyId: string,
    wanted: readonly string[],
    now: Date,
  ): Promise<readonly PaperclipIssue[]> {
    if (wanted.length === 0) {
      return [];
    }
    const known = this.known.get(companyId);
    if (known === undefined || now.getTime() - known.fullyReadAt >= ISSUES_FULL_INTERVAL_MS) {
      return this.readFully(client, companyId, wanted, now);
    }
    const recent = await client.newestIssues(companyId, RECENT_LIMIT);
    const byId = new Map([...known.byId.values(), ...recent].map((issue) => [issue.id, issue]));
    if (!meetsKnown(recent, known.byId)) {
      return this.readFully(client, companyId, wanted, now);
    }
    if (wanted.some((id) => !byId.has(id) && !known.absent.has(id))) {
      return this.readFully(client, companyId, wanted, now);
    }
    this.known.set(companyId, { ...known, byId });
    return [...byId.values()];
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
    wanted: readonly string[],
    now: Date,
  ): Promise<readonly PaperclipIssue[]> {
    const byId = new Map<string, PaperclipIssue>();
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const issues = await client.newestIssues(companyId, FULL_LIMIT, page * FULL_LIMIT);
      issues.forEach((issue) => {
        byId.set(issue.id, issue);
      });
      if (issues.length < FULL_LIMIT || wanted.every((id) => byId.has(id))) {
        break;
      }
    }
    const absent = new Set(wanted.filter((id) => !byId.has(id)));
    this.known.set(companyId, { byId, absent, fullyReadAt: now.getTime() });
    return [...byId.values()];
  }
}
