import type { AgentLauncher, LaunchOutcome, LaunchRequest } from '@relay/agent-launch';
import type { DraftStore } from '../draft/draft-store';
import type { DraftTurns } from '../draft/draft-turns';
import type { AcceptedLaunch, DraftChange, LaunchDraft } from '../draft/launch-draft';
import type { ComponentResponse } from '../interaction/component-response';
import { summarizeFailure, type DiscordLog } from '../log';
import type { MessageSelection } from '../selection/message-selection';
import { draftView, launchingView } from '../view/draft-view';
import type { LaunchJournal } from './launch-journal';

export interface LaunchRunnerDependencies {
  drafts: DraftStore;
  turns: DraftTurns;
  selection: MessageSelection;
  launcher: AgentLauncher;
  journal: LaunchJournal;
  log: DiscordLog;
}

export class LaunchRunner {
  constructor(private readonly dependencies: LaunchRunnerDependencies) {}

  async begin(
    response: ComponentResponse,
    draft: LaunchDraft,
    launch: AcceptedLaunch,
  ): Promise<(() => Promise<void>) | null> {
    const { drafts, log } = this.dependencies;
    drafts.update(draft.id, (current) => ({ ...current, phase: { name: 'launching', launch } }));
    try {
      await response.show(launchingView());
    } catch (error) {
      log.write({
        event: 'interaction-failed',
        interactionId: response.interaction.id,
        failure: summarizeFailure(error),
      });
      drafts.restore(draft);
      await this.deliver(response, draft);
      return null;
    }
    return () => this.finish(response, draft, launch);
  }

  private async finish(
    response: ComponentResponse,
    draft: LaunchDraft,
    launch: AcceptedLaunch,
  ): Promise<void> {
    const { drafts, turns } = this.dependencies;
    const outcome = await this.launch(draft.id, launch.request);
    const change = await this.settle(draft, launch, outcome);
    await turns.take(draft.id, () =>
      this.deliver(response, drafts.update(draft.id, change) ?? change(draft)),
    );
  }

  private async launch(draftId: string, request: LaunchRequest): Promise<LaunchOutcome> {
    const { launcher, log } = this.dependencies;
    try {
      return await launcher.launch(request);
    } catch (error) {
      log.write({ event: 'launch-crashed', draftId, failure: summarizeFailure(error) });
      return { status: 'failed', reason: 'uncertain', detail: '' };
    }
  }

  private async settle(
    draft: LaunchDraft,
    launch: AcceptedLaunch,
    outcome: LaunchOutcome,
  ): Promise<DraftChange> {
    const { journal, log, selection } = this.dependencies;
    if (outcome.status === 'failed') {
      return this.settleFailure(draft.id, launch, outcome);
    }
    const { isEarlier, threadId, url } = outcome;
    selection.remove(draft.container.containerId, draft.selectedMessages);
    if (isEarlier === true) {
      log.write({ event: 'launch-found', draftId: draft.id, threadId });
      return (current) => ({ ...current, phase: { name: 'already-running', url } });
    }
    log.write({ event: 'launch-started', draftId: draft.id, threadId });
    const { choiceSaved } = await journal.record(launch, draft.preferenceContainerId);
    const { projectTitle } = launch;
    return (current) => ({
      ...current,
      phase: { name: 'started', projectTitle, url, choiceSaved },
    });
  }

  private settleFailure(
    draftId: string,
    launch: AcceptedLaunch,
    { reason, detail }: Extract<LaunchOutcome, { status: 'failed' }>,
  ): DraftChange {
    this.dependencies.log.write({ event: 'launch-failed', draftId, reason });
    if (reason !== 'uncertain') {
      return (current) => ({ ...current, phase: { name: 'failed', launch, reason, detail } });
    }
    return (current) => ({
      ...current,
      attempt: current.attempt + 1,
      remember: launch.remember,
      isUnsettled: true,
      phase: { name: 'choosing' },
    });
  }

  private async deliver(response: ComponentResponse, draft: LaunchDraft): Promise<void> {
    try {
      await response.edit(draftView(draft));
    } catch (error) {
      this.dependencies.log.write({
        event: 'launch-result-undelivered',
        draftId: draft.id,
        failure: summarizeFailure(error),
      });
    }
  }
}
