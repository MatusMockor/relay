import type {
  LaunchPreferenceRepository,
  LaunchChoice,
  RecoveredLaunch,
  StartedLaunch,
} from '@relay/agent-launch';
import type { Logger } from '@relay/engine';
import type {
  LauncherDraft,
  LauncherEarlier,
  LauncherLaunchInput,
  LauncherLaunchResult,
  LauncherOptions,
  LauncherSource,
} from '@relay/shared/domain';
import type { LaunchDraft } from './launch-draft';
import type { LaunchDraftStore } from './launch-draft-store';
import type { LaunchSource, PreferenceContainer } from './source/launch-source';
import { mailLaunchSource } from './source/mail-launch-source';
import { slackLaunchSource } from './source/slack-launch-source';
import { SIGN_IN_REQUIRED, toLauncherFailure } from './t3/t3-failure';
import type { T3Runtimes } from './t3/t3-runtimes';

export interface LaunchDeskDeps {
  readonly drafts: LaunchDraftStore;
  readonly runtimes: T3Runtimes;
  readonly preferences: LaunchPreferenceRepository;
  readonly logger: Logger;
}

const toLaunchSource = (source: LauncherSource): LaunchSource =>
  source.kind === 'slack' ? slackLaunchSource(source) : mailLaunchSource(source);

const toView = (draft: LaunchDraft): LauncherDraft => ({
  draftId: draft.id,
  place: draft.source.container.name,
  rememberFor: draft.source.preference?.label ?? null,
  omittedMessages: draft.omitted,
  messages: draft.messages.map(({ id, author, sentAt, text, attachments }) => ({
    id,
    author,
    sentAt,
    text,
    attachments: attachments.map(({ name }) => name),
  })),
});

export class LaunchDesk {
  constructor(private readonly deps: LaunchDeskDeps) {}

  open(source: LauncherSource): LauncherDraft {
    return toView(this.deps.drafts.open(toLaunchSource(source)));
  }

  async options(draftId: string): Promise<LauncherOptions> {
    const { preference } = this.deps.drafts.require(draftId).source;
    const runtime = await this.deps.runtimes.current();
    if (runtime === null) {
      return { status: 'failed', ...SIGN_IN_REQUIRED };
    }
    try {
      const [report, preferred] = await Promise.all([
        runtime.directory.machineReport(),
        this.preferredChoice(preference),
      ]);
      return { status: 'ready', ...report, preferred };
    } catch (error) {
      return { status: 'failed', ...toLauncherFailure(error) };
    }
  }

  async reconcile(draftId: string): Promise<LauncherEarlier> {
    const draft = this.deps.drafts.require(draftId);
    const runtime = await this.deps.runtimes.current();
    if (runtime === null) {
      return { started: null, unsettled: null };
    }
    const { started, unsettled } = await draft.reconcile(runtime.launcher, this.reportCrash);
    if (started === null) {
      return { started, unsettled };
    }
    const choiceSaved = await this.adopted(draft, started);
    return { started: { url: started.url, choiceSaved }, unsettled };
  }

  async launch({
    draftId,
    choice,
    remember,
    repeat,
  }: LauncherLaunchInput): Promise<LauncherLaunchResult> {
    const draft = this.deps.drafts.require(draftId);
    const runtime = await this.deps.runtimes.current();
    if (runtime === null) {
      return { outcome: { status: 'failed', ...SIGN_IN_REQUIRED }, choiceSaved: false };
    }
    const { request, outcome } = await draft.launch(
      runtime.launcher,
      { choice, remember, repeat },
      this.reportCrash,
    );
    if (outcome.status === 'failed') {
      this.deps.logger.warn('Agent launch failed', { reason: outcome.reason });
      return { outcome, choiceSaved: false };
    }
    if (outcome.isEarlier === true) {
      return { outcome, choiceSaved: await this.adopted(draft, outcome) };
    }
    const launched = { choice: request.choice, remember: request.remember ?? false };
    return { outcome, choiceSaved: await this.saved(draft, launched) };
  }

  private readonly reportCrash = (error: unknown): void => {
    this.deps.logger.error('Agent launch crashed', { error });
  };

  private async preferredChoice(
    container: PreferenceContainer | null,
  ): Promise<LaunchChoice | null> {
    const { preferences } = this.deps;
    const remembered =
      container === null ? null : await preferences.forContainer(container.kind, container.id);
    return remembered ?? (await preferences.lastUsed());
  }

  private adopted(draft: LaunchDraft, { recovered }: StartedLaunch): Promise<boolean> {
    return recovered === undefined ? Promise.resolve(true) : this.saved(draft, recovered);
  }

  private async saved(
    { source }: LaunchDraft,
    { choice, remember }: RecoveredLaunch,
  ): Promise<boolean> {
    const { preferences, logger } = this.deps;
    const container = remember ? source.preference : null;
    try {
      await preferences.saveLastUsed(choice);
      if (container !== null) {
        await preferences.remember(container.kind, container.id, choice);
      }
      return true;
    } catch (error) {
      logger.warn('The launch choice was not saved', { error });
      return false;
    }
  }
}
