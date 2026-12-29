import type { KeyedTurns } from '@relay/agent-launch';
import type { LaunchDraft } from '../draft/launch-draft';
import type { MessageSelection } from './message-selection';

export class UsedMessages {
  constructor(
    private readonly selection: MessageSelection,
    private readonly channels: KeyedTurns,
  ) {}

  drop({
    container: { containerId },
    selectedMessages,
  }: Pick<LaunchDraft, 'container' | 'selectedMessages'>): Promise<void> {
    return this.channels.take(containerId, () => {
      this.selection.remove(containerId, selectedMessages);
    });
  }
}
