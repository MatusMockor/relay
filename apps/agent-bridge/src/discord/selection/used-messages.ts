import type { KeyedTurns } from '@relay/agent-launch';
import type { LaunchDraft } from '../draft/launch-draft';
import { undoOnFailure } from '../interaction/undo-on-failure';
import type { MessageSelection } from './message-selection';

type DraftMessages = Pick<LaunchDraft, 'container' | 'selectedMessages'>;

export class UsedMessages {
  constructor(
    private readonly selection: MessageSelection,
    private readonly channels: KeyedTurns,
  ) {}

  drop({ container: { containerId }, selectedMessages }: DraftMessages): Promise<void> {
    return this.channels.take(containerId, () => {
      this.selection.remove(containerId, selectedMessages);
    });
  }

  dropWhen(
    { container: { containerId }, selectedMessages }: DraftMessages,
    confirm: () => Promise<void>,
  ): Promise<void> {
    return this.channels.take(containerId, () => {
      const undo = this.selection.remove(containerId, selectedMessages);
      return undoOnFailure(confirm(), undo);
    });
  }
}
