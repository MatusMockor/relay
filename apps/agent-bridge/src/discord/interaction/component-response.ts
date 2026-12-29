import type { InteractionApi, InteractionHandle, MessageView } from '../rest/interaction-api';
import { timeUntilDefer } from './defer-window';

export class ComponentResponse {
  private readonly timer: NodeJS.Timeout;
  private deferral: Promise<void> | null = null;

  constructor(
    private readonly api: InteractionApi,
    readonly interaction: InteractionHandle,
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
      await this.api.update(this.interaction, view);
      return;
    }
    await this.deferral;
    await this.edit(view);
  }

  edit(view: MessageView): Promise<void> {
    return this.api.editOriginal(this.interaction, view);
  }

  acknowledge(): Promise<void> {
    clearTimeout(this.timer);
    return this.defer();
  }

  private defer(): Promise<void> {
    this.deferral ??= this.api.deferUpdate(this.interaction);
    return this.deferral;
  }
}
