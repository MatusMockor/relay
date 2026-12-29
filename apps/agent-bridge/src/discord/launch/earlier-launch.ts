import type { LaunchOutcome, LaunchReconciler } from '@relay/agent-launch';
import type { DraftChange, LaunchDraft } from '../draft/launch-draft';
import { summarizeFailure, type DiscordLog } from '../log';
import type { MessageSelection } from '../selection/message-selection';

export interface EarlierLaunchDependencies {
  launcher: LaunchReconciler;
  selection: MessageSelection;
  log: DiscordLog;
}

const settled: DraftChange = (draft) => ({ ...draft, isUnsettled: false });

const unsettled: DraftChange = (draft) => ({ ...draft, isUnsettled: true });

const signedOut: DraftChange = (draft) => ({
  ...draft,
  isUnsettled: true,
  loadFailure: 'sign-in-required',
});

export class EarlierLaunch {
  constructor(private readonly dependencies: EarlierLaunchDependencies) {}

  async check(draft: LaunchDraft): Promise<DraftChange> {
    const { log, selection } = this.dependencies;
    const outcome = await this.reconcile(draft);
    if (outcome === null) {
      return settled;
    }
    if (outcome.status === 'failed') {
      return outcome.reason === 'sign-in-required' ? signedOut : unsettled;
    }
    const { threadId, url } = outcome;
    log.write({ event: 'launch-found', draftId: draft.id, threadId });
    selection.remove(draft.container.containerId, draft.selectedMessages);
    return (current) => ({ ...current, phase: { name: 'already-running', url } });
  }

  private async reconcile(draft: LaunchDraft): Promise<LaunchOutcome | null> {
    const { launcher, log } = this.dependencies;
    try {
      return await launcher.reconcile(draft);
    } catch (error) {
      log.write({
        event: 'launch-check-failed',
        draftId: draft.id,
        failure: summarizeFailure(error),
      });
      return { status: 'failed', reason: 'uncertain', detail: '' };
    }
  }
}
