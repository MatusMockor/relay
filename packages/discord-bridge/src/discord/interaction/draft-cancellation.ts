import type { DraftStore } from '../draft/draft-store';
import type { DraftChange, LaunchDraft } from '../draft/launch-draft';
import type { UsedMessages } from '../selection/used-messages';
import { cancelledView } from '../view/cancelled-view';
import type { InteractionResponse } from './interaction-response';
import { undoOnFailure } from './undo-on-failure';

const cancelled: DraftChange = (draft) => ({
  ...draft,
  messages: [],
  selectedMessages: [],
  load: null,
  loadFailure: null,
  picker: null,
  adding: null,
  folderLoad: null,
  phase: { name: 'cancelled' },
});

export const isCancellable = ({ phase }: LaunchDraft): boolean =>
  phase.name === 'choosing' || phase.name === 'failed';

export class DraftCancellation {
  constructor(
    private readonly drafts: DraftStore,
    private readonly used: UsedMessages,
  ) {}

  async cancel(response: InteractionResponse, draft: LaunchDraft): Promise<void> {
    this.drafts.update(draft.id, cancelled);
    const answered = this.used.dropWhen(draft, () => response.show(cancelledView(draft)));
    await undoOnFailure(answered, () => {
      this.drafts.restore(draft);
    });
  }
}
