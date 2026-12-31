import type { AgentLauncher, KeyedTurns, LaunchOutcome, LaunchRequest } from '@relay/agent-launch';
import type { DraftStore } from '../draft/draft-store';
import type { AcceptedLaunch, DraftChange, LaunchDraft } from '../draft/launch-draft';
import type { InteractionResponse } from '../interaction/interaction-response';
import { summarizeFailure, type DiscordLog } from '../log';
import type { UsedMessages } from '../selection/used-messages';
import { draftView, launchingView } from '../view/draft-view';
import type { EarlierLaunch } from './earlier-launch';
import type { LaunchDetailsKeeper } from './launch-details-keeper';
import type { LaunchJournal } from './launch-journal';

export interface LaunchRunnerDependencies {
  drafts: DraftStore;
  turns: KeyedTurns;
  used: UsedMessages;
  launcher: AgentLauncher;
  journal: LaunchJournal;
  details: Pick<LaunchDetailsKeeper, 'describe' | 'settle'>;
  earlier: EarlierLaunch;
  log: DiscordLog;
}

export class LaunchRunner {
  constructor(private readonly dependencies: LaunchRunnerDependencies) {}

  async begin(
    response: InteractionResponse,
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
    response: InteractionResponse,
    draft: LaunchDraft,
    launch: AcceptedLaunch,
  ): Promise<void> {
    const { details, drafts, turns } = this.dependencies;
    await details.describe(launch);
    const outcome = await this.launch(draft.id, launch.request);
    const change = await this.settle(draft, launch, outcome);
    await turns.take(draft.id, () =>
      this.deliver(response, drafts.update(draft.id, change) ?? change(draft)),
    );
    await details.settle(launch);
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
    const { earlier, journal, log, used } = this.dependencies;
    if (outcome.status === 'failed') {
      return this.settleFailure(draft.id, launch, outcome);
    }
    const { followUps = [], threadId, url } = outcome;
    if (outcome.isEarlier === true) {
      const [adopted] = await Promise.all([earlier.adopt(draft, outcome), used.drop(draft)]);
      return (current) => ({ ...adopted(current), phase: { name: 'choosing' } });
    }
    log.write({ event: 'launch-started', draftId: draft.id, threadId });
    const [{ choiceSaved }] = await Promise.all([
      journal.record(draft, followUps),
      used.drop(draft),
    ]);
    return (current) => ({
      ...current,
      phase: { name: 'started', projectTitle: launch.projectTitle, url, choiceSaved },
    });
  }

  private settleFailure(
    draftId: string,
    launch: AcceptedLaunch,
    { reason, detail, mayHaveStarted = false }: Extract<LaunchOutcome, { status: 'failed' }>,
  ): DraftChange {
    this.dependencies.log.write({ event: 'launch-failed', draftId, reason });
    if (reason !== 'uncertain') {
      return (current) => ({
        ...current,
        isUnsettled: current.isUnsettled || mayHaveStarted,
        phase: { name: 'failed', launch, reason, detail },
      });
    }
    return (current) => ({
      ...current,
      attempt: current.attempt + 1,
      remember: launch.request.remember ?? false,
      isUnsettled: true,
      phase: { name: 'choosing' },
    });
  }

  private async deliver(response: InteractionResponse, draft: LaunchDraft): Promise<void> {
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
