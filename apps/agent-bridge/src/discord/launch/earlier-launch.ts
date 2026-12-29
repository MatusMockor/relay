import type { EarlierLaunches, LaunchReconciler, StartedLaunch } from '@relay/agent-launch';
import type { DraftChange, LaunchDraft } from '../draft/launch-draft';
import { summarizeFailure, type DiscordLog } from '../log';
import type { MessageSelection } from '../selection/message-selection';
import type { LaunchJournal } from './launch-journal';

export interface EarlierLaunchDependencies {
  launcher: LaunchReconciler;
  journal: LaunchJournal;
  selection: MessageSelection;
  log: DiscordLog;
}

const UNKNOWN: EarlierLaunches = {
  started: null,
  unsettled: { status: 'failed', reason: 'uncertain', detail: '' },
};

const unchanged: DraftChange = (draft) => draft;

export class EarlierLaunch {
  constructor(private readonly dependencies: EarlierLaunchDependencies) {}

  async check(draft: LaunchDraft): Promise<DraftChange> {
    const { started, unsettled } = await this.reconcile(draft);
    const adopted = started === null ? unchanged : await this.adopt(draft, started);
    return (current) => ({
      ...adopted(current),
      isUnsettled: unsettled !== null,
      loadFailure:
        unsettled?.reason === 'sign-in-required' ? 'sign-in-required' : current.loadFailure,
    });
  }

  async adopt(
    draft: LaunchDraft,
    { recovered, threadId, url }: StartedLaunch,
  ): Promise<DraftChange> {
    const { journal, log, selection } = this.dependencies;
    log.write({ event: 'launch-found', draftId: draft.id, threadId });
    if (recovered === undefined) {
      return (current) => ({ ...current, earlier: { url, choiceSaved: true } });
    }
    selection.remove(draft.container.containerId, draft.selectedMessages);
    const { choiceSaved } = await journal.record(draft, recovered);
    return (current) => ({ ...current, remember: false, earlier: { url, choiceSaved } });
  }

  private async reconcile(draft: LaunchDraft): Promise<EarlierLaunches> {
    const { launcher, log } = this.dependencies;
    try {
      return await launcher.reconcile(draft);
    } catch (error) {
      log.write({
        event: 'launch-check-failed',
        draftId: draft.id,
        failure: summarizeFailure(error),
      });
      return UNKNOWN;
    }
  }
}
