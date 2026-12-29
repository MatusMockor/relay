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
    const result = selection.add(channel.id, toSourceMessage(guildId, channel.id, message));
    await api.reply(interaction, selectionView(result));
  }

  private async check(interaction: InteractionHandle, command: MessageCommand): Promise<void> {
    const { drafts, picker, responses, selection } = this.dependencies;
    const { guildId, channel, message } = command;
    const target = toSourceMessage(guildId, channel.id, message);
    const draft = drafts.create({
      container: toSourceContainer(guildId, channel),
      preferenceContainerId: preferenceContainerId(channel),
      messages: mergeMessages(selection.list(channel.id), target),
    });
    const view = picker.open(draft).then((opened) => (opened ? draftView(opened) : expiredView()));
    await responses.reply(interaction, view);
  }
}
