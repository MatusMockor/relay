import type { PaperclipClient } from './paperclip-client';
import type { PaperclipIssue } from './paperclip-schemas';

export const ISSUES_FULL_INTERVAL_MS = 5 * 60_000;
const FULL_LIMIT = 1_000;
const RECENT_LIMIT = 100;

interface KnownIssues {
  readonly byId: ReadonlyMap<string, PaperclipIssue>;
  readonly absent: ReadonlySet<string>;
  readonly fullyReadAt: number;
}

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
    const byId = new Map(known.byId);
    (await client.newestIssues(companyId, RECENT_LIMIT)).forEach((issue) => {
      byId.set(issue.id, issue);
    });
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
    const issues = await client.newestIssues(companyId, FULL_LIMIT);
    const byId = new Map(issues.map((issue) => [issue.id, issue]));
    const absent = new Set(wanted.filter((id) => !byId.has(id)));
    this.known.set(companyId, { byId, absent, fullyReadAt: now.getTime() });
    return issues;
  }
}
