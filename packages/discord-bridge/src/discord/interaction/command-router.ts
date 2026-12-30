import type { KeyedTurns } from '@relay/agent-launch';
import { CHECK_COMMAND, SELECT_COMMAND } from '../commands';
import type { DraftStore } from '../draft/draft-store';
import type { LaunchDraft } from '../draft/launch-draft';
import type { PickerService } from '../picker/picker-service';
import type { InteractionApi, InteractionHandle } from '../rest/interaction-api';
import { mergeMessages, type MessageSelection } from '../selection/message-selection';
import { preferenceContainerId, toSourceContainer } from '../source/source-container';
import { toSourceMessage } from '../source/source-message';
import { textBlock } from '../view/components';
import { draftView, expiredView } from '../view/draft-view';
import type { MessageCommand } from './interaction-schema';
import type { SelectionCommands } from './selection-commands';
import type { TimedResponse } from './timed-response';

export interface CommandRouterDependencies {
  api: InteractionApi;
  responses: TimedResponse;
  drafts: DraftStore;
  selection: MessageSelection;
  selecting: SelectionCommands;
  channels: KeyedTurns;
  picker: PickerService;
}

type CommandHandler = (interaction: InteractionHandle, command: MessageCommand) => Promise<void>;

export class CommandRouter {
  private readonly handlers: ReadonlyMap<string, CommandHandler> = new Map([
    [CHECK_COMMAND, (interaction, command) => this.check(interaction, command)],
    [
      SELECT_COMMAND,
      (interaction, command) => this.dependencies.selecting.add(interaction, command),
    ],
  ]);

  constructor(private readonly dependencies: CommandRouterDependencies) {}

  async handle(interaction: InteractionHandle, command: MessageCommand): Promise<void> {
    const handler = this.handlers.get(command.name);
    if (handler === undefined) {
      await this.dependencies.api.reply(interaction, [textBlock('Tento príkaz nepoznám.')]);
      return;
    }
    await handler(interaction, command);
  }

  private async check(interaction: InteractionHandle, command: MessageCommand): Promise<void> {
    const { channels, drafts, picker, responses } = this.dependencies;
    const view = channels
      .take(command.channel.id, () => this.createDraft(command))
      .then(async (draft) => {
        await picker.open(draft);
        const opened = drafts.find(draft.id);
        return opened === null ? expiredView() : draftView(opened);
      });
    await responses.reply(interaction, view);
  }

  private createDraft({ guildId, channel, message }: MessageCommand): LaunchDraft {
    const { drafts, selection } = this.dependencies;
    const selectedMessages = selection.list(channel.id);
    return drafts.create({
      container: toSourceContainer(guildId, channel),
      preferenceContainerId: preferenceContainerId(channel),
      messages: mergeMessages(selectedMessages, toSourceMessage(guildId, channel.id, message)),
      selectedMessages,
    });
  }
}
