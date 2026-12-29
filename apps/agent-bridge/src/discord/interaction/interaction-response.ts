import type {
  InteractionApi,
  InteractionHandle,
  MessageView,
  ModalView,
} from '../rest/interaction-api';
import { timeUntilDefer } from './defer-window';

export interface FirstAnswer {
  show(view: MessageView): Promise<void>;
  defer(): Promise<void>;
}

export class InteractionResponse {
  private readonly timer: NodeJS.Timeout;
  private deferral: Promise<void> | null = null;

  constructor(
    private readonly api: InteractionApi,
    readonly interaction: InteractionHandle,
    private readonly first: FirstAnswer,
    deferAfterMs: number,
  ) {
    this.timer = setTimeout(
      () => {
        this.defer().catch(() => undefined);
      },
      timeUntilDefer(interaction, deferAfterMs),
    );
  }

  async show(view: MessageView): Promise<void> {
    clearTimeout(this.timer);
    if (this.deferral === null) {
      await this.first.show(view);
      return;
    }
    await this.deferral;
    await this.edit(view);
  }

  async ask(modal: ModalView): Promise<boolean> {
    clearTimeout(this.timer);
    if (this.deferral !== null) {
      return false;
    }
    await this.api.openModal(this.interaction, modal);
    return true;
  }

  edit(view: MessageView): Promise<void> {
    return this.api.editOriginal(this.interaction, view);
  }

  acknowledge(): Promise<void> {
    clearTimeout(this.timer);
    return this.defer();
  }

  private defer(): Promise<void> {
    this.deferral ??= this.first.defer();
    return this.deferral;
  }
}
