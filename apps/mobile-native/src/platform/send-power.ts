import type { JournalDraftSaver } from '../features/compose/journal-draft-saver';
import { AppStatePower, type PowerTarget } from './app-state-power';
import type { ProblemLog } from './background-time';
import type { SendBackground } from './send-background';

export const SUSPEND_FALLBACK_MS = 5_000;

export interface SendPowerParts {
  readonly background: SendBackground;
  readonly drafts: JournalDraftSaver;
  readonly fallbackMs?: number;
  readonly log?: ProblemLog;
}

export const sendAwarePower = (
  target: PowerTarget,
  { background, drafts, fallbackMs = SUSPEND_FALLBACK_MS, log }: SendPowerParts,
): AppStatePower =>
  new AppStatePower(target, {
    background,
    log,
    beforeSuspend: () => background.flushWithin(fallbackMs, () => drafts.flush()),
  });
