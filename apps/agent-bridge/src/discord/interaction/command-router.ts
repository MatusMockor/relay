import { CHECK_COMMAND, SELECT_COMMAND } from '../commands';
import type { DraftStore } from '../draft/draft-store';
import type { PickerService } from '../picker/picker-service';
import type { InteractionApi, InteractionHandle } from '../rest/interaction-api';
import { mergeMessages, type MessageSelection } from '../selection/message-selection';
import { preferenceContainerId, toSourceContainer } from '../source/source-container';
import { toSourceMessage } from '../source/source-message';
import { textBlock } from '../view/components';
import { draftView, expiredView } from '../view/draft-view';
import { selectionView } from '../view/selection-view';
import type { MessageCommand } from './interaction-schema';
import type { TimedResponse } from './timed-response';
import { undoOnFailure } from './undo-on-failure';

export interface CommandRouterDependencies {
  api: InteractionApi;
  responses: TimedResponse;
  drafts: DraftStore;
  selection: MessageSelection;
  picker: PickerService;
}

type CommandHandler = (interaction: InteractionHandle, command: MessageCommand) => Promise<void>;

export class CommandRouter {
  private readonly handlers: ReadonlyMap<string, CommandHandler> = new Map([
    [CHECK_COMMAND, (interaction, command) => this.check(interaction, command)],
    [SELECT_COMMAND, (interaction, command) => this.select(interaction, command)],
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

  private async select(interaction: InteractionHandle, command: MessageCommand): Promise<void> {
    const { api, selection } = this.dependencies;
    const { guildId, channel, message } = command;
    const source = toSourceMessage(guildId, channel.id, message);
    const { result, undo } = selection.add(channel.id, source);
    await undoOnFailure(api.reply(interaction, selectionView(result)), undo);
  }

  private async check(interaction: InteractionHandle, command: MessageCommand): Promise<void> {
    const { drafts, picker, responses, selection } = this.dependencies;
    const { guildId, channel, message } = command;
    const target = toSourceMessage(guildId, channel.id, message);
    const selectedMessages = selection.list(channel.id);
    const draft = drafts.create({
      container: toSourceContainer(guildId, channel),
      preferenceContainerId: preferenceContainerId(channel),
      messages: mergeMessages(selectedMessages, target),
      selectedMessages,
    });
    const view = picker.open(draft).then(() => {
      const opened = drafts.find(draft.id);
      return opened === null ? expiredView() : draftView(opened);
    });
    await responses.reply(interaction, view);
  }
}
