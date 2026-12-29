import type { KeyedTurns } from '@relay/agent-launch';
import type { DraftStore } from '../draft/draft-store';
import { draftView, expiredView } from '../view/draft-view';
import type { SlowWork } from './draft-click';
import type { InteractionResponse } from './interaction-response';

export class DraftPresenter {
  constructor(
    private readonly drafts: DraftStore,
    private readonly turns: KeyedTurns,
  ) {}

  async showCurrent(response: InteractionResponse, draftId: string): Promise<null> {
    const draft = this.drafts.find(draftId);
    await response.show(draft === null ? expiredView() : draftView(draft));
    return null;
  }

  showAfter(response: InteractionResponse, draftId: string, work: () => Promise<void>): SlowWork {
    return async () => {
      await work();
      await this.turns.take(draftId, () => this.showCurrent(response, draftId));
    };
  }
}
