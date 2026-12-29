import {
  type DefaultModelRepository,
  type LaunchChoice,
  type LaunchPreferenceRepository,
  modelWishes,
  type ModelReference,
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
import { LaunchFollowUps } from './launch-follow-ups';
import type { LaunchSource, PreferenceContainer } from './source/launch-source';
import { mailLaunchSource } from './source/mail-launch-source';
import { slackLaunchSource } from './source/slack-launch-source';
import { SIGN_IN_REQUIRED, toLauncherFailure } from './t3/t3-failure';
import type { T3Runtimes } from './t3/t3-runtimes';

export interface LaunchDeskDeps {
  readonly drafts: LaunchDraftStore;
  readonly runtimes: T3Runtimes;
  readonly preferences: LaunchPreferenceRepository;
  readonly defaultModels: DefaultModelRepository;
  readonly logger: Logger;
}

interface WantedChoice {
  readonly preferred: LaunchChoice | null;
  readonly wishes: ModelReference[];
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
  private readonly followUps: LaunchFollowUps;

  constructor(private readonly deps: LaunchDeskDeps) {
    this.followUps = new LaunchFollowUps(deps);
  }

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
      const [report, wanted] = await Promise.all([
        runtime.directory.machineReport(),
        this.wantedChoice(preference),
      ]);
      return { status: 'ready', ...report, ...wanted };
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
    const choiceSaved = await this.followUps.finish(
      runtime.launcher,
      draft.source.preference,
      started,
    );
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
    const outcome = await draft.launch(
      runtime.launcher,
      { choice, remember, repeat },
      this.reportCrash,
    );
    if (outcome.status === 'failed') {
      this.deps.logger.warn('Agent launch failed', { reason: outcome.reason });
      return { outcome, choiceSaved: false };
    }
    const choiceSaved = await this.followUps.finish(
      runtime.launcher,
      draft.source.preference,
      outcome,
    );
    return { outcome, choiceSaved };
  }

  private readonly reportCrash = (error: unknown): void => {
    this.deps.logger.error('Agent launch crashed', { error });
  };

  private async wantedChoice(container: PreferenceContainer | null): Promise<WantedChoice> {
    const { defaultModels, preferences } = this.deps;
    const [remembered, defaultModel, lastUsed] = await Promise.all([
      container === null ? null : preferences.forContainer(container.kind, container.id),
      defaultModels.find(),
      preferences.lastUsed(),
    ]);
    return {
      preferred: remembered ?? lastUsed,
      wishes: modelWishes({ remembered, defaultModel, lastUsed }),
    };
  }
}
