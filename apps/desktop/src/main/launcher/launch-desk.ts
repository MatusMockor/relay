import {
  type DefaultModelRepository,
  type LaunchChoice,
  type LaunchOutcome,
  type LaunchPreferenceRepository,
  modelWishes,
  type ModelReference,
} from '@relay/agent-launch';
import type { Logger } from '@relay/engine';
import type {
  LauncherContinueInput,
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
import type { PreferenceContainer } from './source/launch-source';
import { OWN_PREFERENCE } from './source/own-launch-source';
import { toLaunchSource } from './source/to-launch-source';
import { SIGN_IN_REQUIRED, toLauncherFailure } from './t3/t3-failure';
import type { T3Runtime, T3Runtimes } from './t3/t3-runtimes';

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

const isOwn = ({ source }: LaunchDraft): boolean => source.container.kind === 'own';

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
    return this.optionsFor(this.deps.drafts.require(draftId).source.preference);
  }

  ownOptions(): Promise<LauncherOptions> {
    return this.optionsFor(OWN_PREFERENCE);
  }

  async reconcile(draftId: string): Promise<LauncherEarlier> {
    const draft = this.deps.drafts.require(draftId);
    const runtime = await this.deps.runtimes.current();
    if (runtime === null) {
      return { started: null, unsettled: isOwn(draft) ? SIGN_IN_REQUIRED : null };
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
    return this.finish(draft, ({ launcher }) =>
      draft.launch(launcher, { choice, remember, repeat }, this.reportCrash),
    );
  }

  async continueLaunch({
    draftId,
    acceptedRisk,
  }: LauncherContinueInput): Promise<LauncherLaunchResult> {
    const draft = this.deps.drafts.require(draftId);
    return this.finish(draft, ({ launcher }) =>
      draft.continueLaunch(launcher, acceptedRisk, this.reportCrash),
    );
  }

  private async finish(
    { source }: LaunchDraft,
    send: (runtime: T3Runtime) => Promise<LaunchOutcome>,
  ): Promise<LauncherLaunchResult> {
    const runtime = await this.deps.runtimes.current();
    if (runtime === null) {
      return { outcome: { status: 'failed', ...SIGN_IN_REQUIRED }, choiceSaved: false };
    }
    const outcome = await send(runtime);
    if (outcome.status === 'failed') {
      this.deps.logger.warn('Agent launch failed', { reason: outcome.reason });
      return { outcome, choiceSaved: false };
    }
    const choiceSaved = await this.followUps.finish(runtime.launcher, source.preference, outcome);
    return { outcome, choiceSaved };
  }

  private readonly reportCrash = (error: unknown): void => {
    this.deps.logger.error('Agent launch crashed', { error });
  };

  private async optionsFor(preference: PreferenceContainer | null): Promise<LauncherOptions> {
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
