import type { DraftStore } from '../draft/draft-store';
import type { LaunchDraft } from '../draft/launch-draft';
import type { LaunchRunner } from '../launch/launch-runner';
import type { PickerService } from '../picker/picker-service';
import type { InteractionApi, InteractionHandle, MessageView } from '../rest/interaction-api';
import type { MessageSelection } from '../selection/message-selection';
import { CLEAR_SELECTION_ID, parseControlId, type DraftControl } from '../view/control-id';
import { changedPickerView, draftView, expiredView } from '../view/draft-view';
import { clearedSelectionView } from '../view/selection-view';
import type { ComponentClick } from './interaction-schema';
import type { TimedResponse } from './timed-response';
import { undoOnFailure } from './undo-on-failure';

export interface ComponentRouterDependencies {
  api: InteractionApi;
  responses: TimedResponse;
  drafts: DraftStore;
  selection: MessageSelection;
  picker: PickerService;
  runner: LaunchRunner;
}

interface DraftClick {
  interaction: InteractionHandle;
  draft: LaunchDraft;
  revision: number;
  value: string;
}

type ControlHandler = (click: DraftClick) => Promise<void>;

const viewOf = (draft: LaunchDraft | null): MessageView =>
  draft === null ? expiredView() : draftView(draft);

export class ComponentRouter {
  private readonly controls: Readonly<Record<DraftControl, ControlHandler>> = {
    project: (click) => this.choose(click, 'project'),
    agent: (click) => this.choose(click, 'agent'),
    action: (click) => this.choose(click, 'action'),
    machine: (click) => this.chooseMachine(click),
    start: (click) => this.start(click, false),
    'start-remember': (click) => this.start(click, true),
    retry: (click) => this.retry(click),
    reload: (click) => this.reload(click),
  };

  constructor(private readonly dependencies: ComponentRouterDependencies) {}

  async handle(interaction: InteractionHandle, click: ComponentClick): Promise<void> {
    const { api, drafts, selection } = this.dependencies;
    if (click.customId === CLEAR_SELECTION_ID) {
      const undo = selection.clear(click.channelId);
      await undoOnFailure(api.update(interaction, clearedSelectionView()), undo);
      return;
    }
    const target = parseControlId(click.customId);
    const draft = target && drafts.find(target.draftId);
    if (target === null || draft === null) {
      await api.update(interaction, expiredView());
      return;
    }
    if (draft.phase.name === 'launching') {
      await api.deferUpdate(interaction);
      return;
    }
    await this.controls[target.control]({
      interaction,
      draft,
      revision: target.revision,
      value: click.value ?? '',
    });
  }

  private choose(
    { interaction, draft, value }: DraftClick,
    field: 'project' | 'agent' | 'action',
  ): Promise<void> {
    const { api, picker } = this.dependencies;
    return api.update(interaction, viewOf(picker.choose(draft, field, value)));
  }

  private chooseMachine({ interaction, draft, value }: DraftClick): Promise<void> {
    const { picker, responses } = this.dependencies;
    return responses.update(interaction, picker.chooseMachine(draft, value).then(viewOf));
  }

  private start({ interaction, draft, revision }: DraftClick, remember: boolean): Promise<void> {
    const { api, runner } = this.dependencies;
    if (draft.phase.name !== 'choosing') {
      return api.update(interaction, draftView(draft));
    }
    if (draft.picker !== null && draft.picker.revision !== revision) {
      return api.update(interaction, changedPickerView(draft));
    }
    return runner.run(interaction, draft, remember);
  }

  private retry({ interaction, draft }: DraftClick): Promise<void> {
    const { api, runner } = this.dependencies;
    if (draft.phase.name !== 'failed') {
      return api.update(interaction, draftView(draft));
    }
    return runner.run(interaction, draft, draft.remember);
  }

  private reload({ interaction, draft }: DraftClick): Promise<void> {
    const { api, picker, responses } = this.dependencies;
    if (draft.phase.name !== 'choosing' || draft.picker !== null) {
      return api.update(interaction, draftView(draft));
    }
    return responses.update(interaction, picker.open(draft).then(viewOf));
  }
}
