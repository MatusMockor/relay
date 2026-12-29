import type { KeyedTurns } from '@relay/agent-launch';
import type { InteractionHandle } from '../rest/interaction-api';
import type { MessageSelection, SelectionVersion } from '../selection/message-selection';
import { toSourceMessage } from '../source/source-message';
import { clearResultView, selectionView } from '../view/selection-view';
import type { MessageCommand } from './interaction-schema';
import type { TimedResponse } from './timed-response';
import { undoOnFailure } from './undo-on-failure';

export interface SelectionCommandsDependencies {
  responses: TimedResponse;
  selection: MessageSelection;
  channels: KeyedTurns;
}

export class SelectionCommands {
  constructor(private readonly dependencies: SelectionCommandsDependencies) {}

  async add(interaction: InteractionHandle, command: MessageCommand): Promise<void> {
    const { channels, responses, selection } = this.dependencies;
    const { guildId, channel, message } = command;
    const source = toSourceMessage(guildId, channel.id, message);
    const response = responses.beginReply(interaction);
    await channels.take(channel.id, () => {
      const { result, undo } = selection.add(channel.id, source);
      return undoOnFailure(response.show(selectionView(result)), undo);
    });
  }

  async clear(
    interaction: InteractionHandle,
    channelId: string,
    version: SelectionVersion,
  ): Promise<void> {
    const { channels, responses, selection } = this.dependencies;
    const response = responses.begin(interaction);
    await channels.take(channelId, () => {
      const { result, undo } = selection.clear(channelId, version);
      return undoOnFailure(response.show(clearResultView(result)), undo);
    });
  }
}
