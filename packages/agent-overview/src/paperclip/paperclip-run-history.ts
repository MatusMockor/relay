import { FAILED_WINDOW_MS } from '../core/shown-window';
import type { PaperclipClient, PaperclipHistory } from './paperclip-client';

export const FULL_READ_INTERVAL_MS = 5 * 60_000;

interface KnownHistory extends PaperclipHistory {
  readonly fullyReadAt: number;
}

export class PaperclipRunHistory {
  private readonly known = new Map<string, KnownHistory>();

  async read(client: PaperclipClient, companyId: string, now: Date): Promise<PaperclipHistory> {
    const known = this.known.get(companyId);
    const since = new Date(now.getTime() - FAILED_WINDOW_MS);
    if (known === undefined || now.getTime() - known.fullyReadAt >= FULL_READ_INTERVAL_MS) {
      const full = await client.finishedRuns(companyId, { since, isFull: true });
      return this.remember(companyId, { ...full, fullyReadAt: now.getTime() });
    }
    const recent = await client.finishedRuns(companyId, { since, isFull: false });
    const byId = new Map([...known.runs, ...recent.runs].map((run) => [run.id, run]));
    return this.remember(companyId, {
      runs: [...byId.values()],
      isComplete: known.isComplete && recent.isComplete,
      fullyReadAt: known.fullyReadAt,
    });
  }

  keepOnly(companyIds: ReadonlySet<string>): void {
    [...this.known.keys()]
      .filter((companyId) => !companyIds.has(companyId))
      .forEach((companyId) => {
        this.known.delete(companyId);
      });
  }

  private remember(companyId: string, history: KnownHistory): KnownHistory {
    this.known.set(companyId, history);
    return history;
  }
}
