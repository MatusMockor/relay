import type { AgentRun } from '@relay/shared/domain';
import { isWithinWindow } from './shown-window';

interface KnownRuns {
  readonly runs: readonly AgentRun[];
  readonly readAt: string;
}

export class LastKnownRuns {
  private readonly known = new Map<string, KnownRuns>();

  remember(place: string, runs: readonly AgentRun[], now: Date): void {
    this.known.set(place, { runs, readAt: now.toISOString() });
  }

  recall(place: string, now: Date): AgentRun[] {
    const known = this.known.get(place);
    if (known === undefined) {
      return [];
    }
    return known.runs
      .filter((run) => isWithinWindow(run, now))
      .map((run) => ({ ...run, outdatedSince: known.readAt }));
  }

  keepOnly(places: ReadonlySet<string>): void {
    [...this.known.keys()]
      .filter((place) => !places.has(place))
      .forEach((place) => {
        this.known.delete(place);
      });
  }
}
