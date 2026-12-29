import type { AgentLauncher, LaunchChoice, LaunchOutcome } from '@relay/agent-launch';
import type { DraftStore } from '../draft/draft-store';
import type { DraftPhase, LaunchDraft } from '../draft/launch-draft';
import { summarizeFailure, type DiscordLog } from '../log';
import { toLaunchChoice } from '../picker/choice';
import type { InteractionApi, InteractionHandle } from '../rest/interaction-api';
import type { MessageSelection } from '../selection/message-selection';
import { draftView, launchingView } from '../view/draft-view';
import type { LaunchJournal } from './launch-journal';
import { launchRequestKey } from './request-key';

export interface LaunchRunnerDependencies {
  api: InteractionApi;
  drafts: DraftStore;
  selection: MessageSelection;
  launcher: AgentLauncher;
  journal: LaunchJournal;
  log: DiscordLog;
}

const readyChoice = ({ picker }: LaunchDraft): LaunchChoice | null => {
  if (picker === null || picker.pendingEnvironmentId !== null) {
    return null;
  }
  return toLaunchChoice(picker.choice);
};

export class LaunchRunner {
  constructor(private readonly dependencies: LaunchRunnerDependencies) {}

  async run(interaction: InteractionHandle, draft: LaunchDraft, remember: boolean): Promise<void> {
    const { api, drafts } = this.dependencies;
    const choice = readyChoice(draft);
    if (choice === null) {
      await api.update(interaction, draftView(draft));
      return;
    }
    drafts.update(draft.id, (current) => ({
      ...current,
      remember,
      phase: { name: 'launching' },
    }));
    if (!(await this.acknowledge(interaction, draft))) {
      return;
    }
    const outcome = await this.launch(draft, choice);
    const phase = await this.settle({ ...draft, remember }, choice, outcome);
    const settled = drafts.update(draft.id, (current) => ({ ...current, phase }));
    await this.show(interaction, settled ?? { ...draft, phase });
  }

  private async acknowledge(interaction: InteractionHandle, draft: LaunchDraft): Promise<boolean> {
    const { api, drafts, log } = this.dependencies;
    try {
      await api.update(interaction, launchingView());
      return true;
    } catch (error) {
      log.write({
        event: 'interaction-failed',
        interactionId: interaction.id,
        failure: summarizeFailure(error),
      });
      drafts.update(draft.id, (current) => ({ ...current, phase: draft.phase }));
      await this.show(interaction, draft);
      return false;
    }
  }

  private async launch(draft: LaunchDraft, choice: LaunchChoice): Promise<LaunchOutcome> {
    const { launcher, log } = this.dependencies;
    try {
      return await launcher.launch({
        requestKey: launchRequestKey(draft.id, choice.action, draft.messages),
        container: draft.container,
        messages: draft.messages,
        choice,
        note: null,
      });
    } catch (error) {
      log.write({
        event: 'launch-crashed',
        draftId: draft.id,
        failure: summarizeFailure(error),
      });
      return { status: 'failed', reason: 'uncertain', detail: '' };
    }
  }

  private async settle(
    draft: LaunchDraft,
    choice: LaunchChoice,
    outcome: LaunchOutcome,
  ): Promise<DraftPhase> {
    const { journal, log, selection } = this.dependencies;
    if (outcome.status === 'failed') {
      log.write({ event: 'launch-failed', draftId: draft.id, reason: outcome.reason });
      return { name: 'failed', reason: outcome.reason, detail: outcome.detail };
    }
    log.write({ event: 'launch-started', draftId: draft.id, threadId: outcome.threadId });
    selection.remove(draft.container.containerId, draft.selectedMessages);
    const { choiceSaved } = await journal.record(draft, choice);
    return {
      name: 'started',
      projectTitle: draft.picker?.choice.project?.title ?? choice.projectId,
      url: outcome.url,
      choiceSaved,
    };
  }

  private async show(interaction: InteractionHandle, draft: LaunchDraft): Promise<void> {
    const { api, log } = this.dependencies;
    try {
      await api.editOriginal(interaction, draftView(draft));
    } catch (error) {
      log.write({
        event: 'launch-result-undelivered',
        draftId: draft.id,
        failure: summarizeFailure(error),
      });
    }
  }
}
