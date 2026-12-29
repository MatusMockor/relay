import type { KeyedTurns } from '@relay/agent-launch';
import type { DraftStore } from '../draft/draft-store';
import type { LaunchDraft } from '../draft/launch-draft';
import { acceptLaunch, isRepeated, type StartOptions } from '../launch/accepted-launch';
import type { LaunchRunner } from '../launch/launch-runner';
import type { DiscordLog } from '../log';
import type { PickerService } from '../picker/picker-service';
import type { ListField } from '../picker/picker-state';
import type { InteractionApi, InteractionHandle, MessageView } from '../rest/interaction-api';
import { textBlock } from '../view/components';
import {
  parseClearSelectionId,
  parseControlId,
  type ControlTarget,
  type DraftControl,
} from '../view/control-id';
import { changedDraftView, draftView, expiredView } from '../view/draft-view';
import { refuseOrigin, type OriginRefusal } from './component-origin';
import { isCancellable, type DraftCancellation } from './draft-cancellation';
import type { InteractionResponse } from './interaction-response';
import type { ComponentClick } from './interaction-schema';
import type { SelectionCommands } from './selection-commands';
import type { TimedResponse } from './timed-response';

export interface ComponentRouterDependencies {
  api: InteractionApi;
  responses: TimedResponse;
  drafts: DraftStore;
  turns: KeyedTurns;
  selecting: SelectionCommands;
  picker: PickerService;
  runner: LaunchRunner;
  cancellation: DraftCancellation;
  log: DiscordLog;
}

interface DraftClick {
  response: InteractionResponse;
  draft: LaunchDraft;
  value: string;
}

type SlowWork = (() => Promise<void>) | null;
type ControlHandler = (click: DraftClick) => Promise<SlowWork>;

const ORIGIN_REFUSAL_TEXT =
  'Tento výber sa dá ovládať iba v súkromnej správe a v kanáli, kde vznikol.';

const isMachineLoading = ({ picker }: LaunchDraft): boolean =>
  (picker?.pendingEnvironmentId ?? null) !== null;

export class ComponentRouter {
  private readonly controls: Readonly<Record<DraftControl, ControlHandler>> = {
    project: (click) => this.choose(click, 'project'),
    folder: (click) => this.choose(click, 'folder'),
    agent: (click) => this.choose(click, 'agent'),
    model: (click) => this.choose(click, 'model'),
    action: (click) => this.choose(click, 'action'),
    machine: (click) => this.chooseMachine(click),
    start: (click) => this.start(click, { remember: false, repeat: false }),
    'start-remember': (click) => this.start(click, { remember: true, repeat: false }),
    'start-anyway': (click) => this.start(click, { remember: click.draft.remember, repeat: true }),
    'start-anyway-remember': (click) => this.start(click, { remember: true, repeat: true }),
    verify: (click) => this.verify(click),
    retry: (click) => this.retry(click),
    reload: (click) => this.reload(click),
    refresh: (click) => this.refresh(click),
    'set-default': (click) => this.setDefault(click),
    cancel: (click) => this.cancel(click),
  };

  constructor(private readonly dependencies: ComponentRouterDependencies) {}

  async handle(interaction: InteractionHandle, click: ComponentClick): Promise<void> {
    const { api, drafts, responses, selecting, turns } = this.dependencies;
    const target = parseControlId(click.customId);
    const draft = target && drafts.find(target.draftId);
    const refusal = refuseOrigin(click, draft);
    if (refusal !== null) {
      await this.refuse(interaction, refusal);
      return;
    }
    const cleared = parseClearSelectionId(click.customId);
    if (cleared !== null) {
      await selecting.clear(interaction, click.channelId, cleared);
      return;
    }
    if (target === null || draft === null) {
      await api.update(interaction, expiredView());
      return;
    }
    const response = responses.begin(interaction);
    const slowWork = await turns.take(draft.id, () =>
      this.accept(response, target, click.value ?? ''),
    );
    await slowWork?.();
  }

  private async refuse(interaction: InteractionHandle, reason: OriginRefusal): Promise<void> {
    const { api, log } = this.dependencies;
    log.write({ event: 'component-refused', interactionId: interaction.id, reason });
    await api.reply(interaction, [textBlock(ORIGIN_REFUSAL_TEXT)]);
  }

  private async accept(
    response: InteractionResponse,
    { draftId, revision, control }: ControlTarget,
    value: string,
  ): Promise<SlowWork> {
    const draft = this.dependencies.drafts.find(draftId);
    if (draft?.phase.name === 'launching') {
      await response.acknowledge();
      return null;
    }
    if (draft !== null && draft.revision === revision) {
      return this.controls[control]({ response, draft, value });
    }
    await response.show(draft === null ? expiredView() : changedDraftView(draft));
    return null;
  }

  private choose({ response, draft, value }: DraftClick, field: ListField): Promise<SlowWork> {
    this.dependencies.picker.choose(draft, field, value);
    return this.showCurrent(response, draft.id);
  }

  private async chooseMachine({ response, draft, value }: DraftClick): Promise<SlowWork> {
    const load = this.dependencies.picker.chooseMachine(draft, value);
    if (load === null) {
      return this.showCurrent(response, draft.id);
    }
    return this.showAfter(response, draft.id, load);
  }

  private async setDefault({ response, draft }: DraftClick): Promise<SlowWork> {
    const isReady = draft.phase.name === 'choosing' && !isMachineLoading(draft);
    const save = isReady ? this.dependencies.picker.setDefault(draft) : null;
    if (save === null) {
      return this.showCurrent(response, draft.id);
    }
    return this.showAfter(response, draft.id, save);
  }

  private async cancel({ response, draft }: DraftClick): Promise<SlowWork> {
    if (!isCancellable(draft)) {
      return this.showCurrent(response, draft.id);
    }
    await this.dependencies.cancellation.cancel(response, draft);
    return null;
  }

  private async start({ response, draft }: DraftClick, options: StartOptions): Promise<SlowWork> {
    const isOffered = draft.phase.name === 'choosing' && isRepeated(draft) === options.repeat;
    const launch = isOffered ? acceptLaunch(draft, options) : null;
    if (launch === null) {
      return this.showCurrent(response, draft.id);
    }
    return this.dependencies.runner.begin(response, draft, launch);
  }

  private async retry({ response, draft }: DraftClick): Promise<SlowWork> {
    if (draft.phase.name !== 'failed') {
      return this.showCurrent(response, draft.id);
    }
    return this.dependencies.runner.begin(response, draft, draft.phase.launch);
  }

  private async verify({ response, draft }: DraftClick): Promise<SlowWork> {
    const { picker } = this.dependencies;
    if (draft.phase.name !== 'choosing' || !draft.isUnsettled || isMachineLoading(draft)) {
      return this.showCurrent(response, draft.id);
    }
    return this.showAfter(response, draft.id, () => picker.verify(draft));
  }

  private async reload({ response, draft }: DraftClick): Promise<SlowWork> {
    const { picker } = this.dependencies;
    if (draft.phase.name !== 'choosing' || draft.loadFailure === null) {
      return this.showCurrent(response, draft.id);
    }
    return this.showAfter(response, draft.id, () => picker.open(draft));
  }

  private async refresh({ response, draft }: DraftClick): Promise<SlowWork> {
    const { picker } = this.dependencies;
    const isVerified = (draft.picker?.catalog.certainty ?? 'verified') === 'verified';
    if (draft.phase.name !== 'choosing' || isVerified || isMachineLoading(draft)) {
      return this.showCurrent(response, draft.id);
    }
    return this.showAfter(response, draft.id, () => picker.refresh(draft));
  }

  private showAfter(
    response: InteractionResponse,
    draftId: string,
    work: () => Promise<void>,
  ): SlowWork {
    return async () => {
      await work();
      await this.dependencies.turns.take(draftId, () => this.showCurrent(response, draftId));
    };
  }

  private async showCurrent(response: InteractionResponse, draftId: string): Promise<null> {
    await response.show(this.currentView(draftId));
    return null;
  }

  private currentView(draftId: string): MessageView {
    const draft = this.dependencies.drafts.find(draftId);
    return draft === null ? expiredView() : draftView(draft);
  }
}
