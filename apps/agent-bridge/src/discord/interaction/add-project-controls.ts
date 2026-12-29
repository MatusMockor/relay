import type { LaunchDraft } from '../draft/launch-draft';
import { isMachineMissing } from '../picker/picker-state';
import type { AddProjectService } from '../projects/add-project-service';
import type { AddProjectControl } from '../view/control-id';
import { pathModal } from '../view/path-modal';
import {
  isMachineLoading,
  type ControlHandler,
  type DraftClick,
  type SlowWork,
} from './draft-click';
import type { DraftPresenter } from './draft-presenter';

const isReady = (draft: LaunchDraft): boolean =>
  draft.phase.name === 'choosing' &&
  draft.picker !== null &&
  !isMachineLoading(draft) &&
  !isMachineMissing(draft.picker);

export class AddProjectControls {
  readonly handlers: Readonly<Record<AddProjectControl, ControlHandler>> = {
    'add-project': (click) => this.open(click),
    'add-path': (click) => this.askForPath(click),
    'add-path-entered': (click) =>
      this.later(click, () => this.adding.propose(click.draft, click.value.trim())),
    'add-open': (click) => this.later(click, () => this.adding.openChild(click.draft, click.value)),
    'add-up': (click) => this.later(click, () => this.adding.openParent(click.draft)),
    'add-use': (click) => this.later(click, () => this.adding.useOpenFolder(click.draft)),
    'add-back': (click) =>
      this.changed(click, () => {
        this.adding.leave(click.draft);
      }),
    'add-confirm': (click) => this.confirm(click),
  };

  constructor(
    private readonly adding: AddProjectService,
    private readonly presenter: DraftPresenter,
  ) {}

  private async open(click: DraftClick): Promise<SlowWork> {
    const { draft } = click;
    const { picker } = draft;
    if (picker === null || !isReady(draft)) {
      return this.presenter.showCurrent(click.response, draft.id);
    }
    if (picker.catalog.canAddProjects === false) {
      return this.changed(click, () => {
        this.adding.refuse(draft);
      });
    }
    if (!this.adding.canBrowse(picker)) {
      return this.askForPath(click);
    }
    return this.later(click, () => this.adding.startBrowsing(draft, picker));
  }

  private async askForPath({ response, draft }: DraftClick): Promise<SlowWork> {
    const isAsked =
      draft.picker !== null && isReady(draft)
        ? await response.ask(pathModal(draft, draft.picker))
        : false;
    return isAsked ? null : this.presenter.showCurrent(response, draft.id);
  }

  private async confirm({ response, draft }: DraftClick): Promise<SlowWork> {
    const add = isReady(draft) ? this.adding.confirm(draft) : null;
    if (add === null) {
      return this.presenter.showCurrent(response, draft.id);
    }
    return this.presenter.showAfter(response, draft.id, add);
  }

  private changed({ response, draft }: DraftClick, change: () => void): Promise<SlowWork> {
    if (isReady(draft)) {
      change();
    }
    return this.presenter.showCurrent(response, draft.id);
  }

  private later({ response, draft }: DraftClick, work: () => Promise<void>): Promise<SlowWork> {
    return isReady(draft)
      ? Promise.resolve(this.presenter.showAfter(response, draft.id, work))
      : this.presenter.showCurrent(response, draft.id);
  }
}
