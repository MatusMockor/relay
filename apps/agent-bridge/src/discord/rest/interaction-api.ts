import {
  ComponentType,
  InteractionResponseType,
  MessageFlags,
  Routes,
  TextInputStyle,
  type APIInteractionResponse,
  type APIMessageTopLevelComponent,
  type RESTPatchAPIInteractionOriginalResponseJSONBody,
} from '@discordjs/core';
import { DiscordAPIError, type REST } from '@discordjs/rest';
import { PATH_INPUT_ID } from '../view/control-id';

export type MessageView = APIMessageTopLevelComponent[];

export interface ModalView {
  customId: string;
  title: string;
  label: string;
  value: string;
  maxLength: number;
}

export interface InteractionHandle {
  id: string;
  token: string;
  receivedAt: number;
}

const RESPOND_WITHIN_MS = 2_700;
const ALREADY_ACKNOWLEDGED = 40060;
const PRIVATE_VIEW_FLAGS: MessageFlags = MessageFlags.Ephemeral | MessageFlags.IsComponentsV2;

const timeLeft = ({ receivedAt }: InteractionHandle): number =>
  Math.max(0, Math.round(receivedAt + RESPOND_WITHIN_MS - performance.now()));

const isAlreadyAcknowledged = (error: unknown): boolean =>
  error instanceof DiscordAPIError && error.code === ALREADY_ACKNOWLEDGED;

export class InteractionApi {
  constructor(
    private readonly rest: REST,
    private readonly applicationId: string,
  ) {}

  reply(interaction: InteractionHandle, view: MessageView): Promise<void> {
    return this.callback(interaction, {
      type: InteractionResponseType.ChannelMessageWithSource,
      data: { flags: PRIVATE_VIEW_FLAGS, allowed_mentions: { parse: [] }, components: view },
    });
  }

  deferReply(interaction: InteractionHandle): Promise<void> {
    return this.callback(interaction, {
      type: InteractionResponseType.DeferredChannelMessageWithSource,
      data: { flags: MessageFlags.Ephemeral },
    });
  }

  update(interaction: InteractionHandle, view: MessageView): Promise<void> {
    return this.callback(interaction, {
      type: InteractionResponseType.UpdateMessage,
      data: { allowed_mentions: { parse: [] }, components: view },
    });
  }

  deferUpdate(interaction: InteractionHandle): Promise<void> {
    return this.callback(interaction, { type: InteractionResponseType.DeferredMessageUpdate });
  }

  openModal(interaction: InteractionHandle, modal: ModalView): Promise<void> {
    const { customId, label, maxLength, title, value } = modal;
    return this.callback(interaction, {
      type: InteractionResponseType.Modal,
      data: {
        custom_id: customId,
        title,
        components: [
          {
            type: ComponentType.Label,
            label,
            component: {
              type: ComponentType.TextInput,
              custom_id: PATH_INPUT_ID,
              style: TextInputStyle.Short,
              required: true,
              max_length: maxLength,
              ...(value !== '' && { value }),
            },
          },
        ],
      },
    });
  }

  async editOriginal({ token }: InteractionHandle, view: MessageView): Promise<void> {
    const body: RESTPatchAPIInteractionOriginalResponseJSONBody = {
      flags: MessageFlags.IsComponentsV2,
      allowed_mentions: { parse: [] },
      components: view,
    };
    await this.rest.patch(Routes.webhookMessage(this.applicationId, token), { body, auth: false });
  }

  private async callback(
    interaction: InteractionHandle,
    body: APIInteractionResponse,
  ): Promise<void> {
    const { id, token } = interaction;
    try {
      await this.rest.post(Routes.interactionCallback(id, token), {
        body,
        auth: false,
        signal: AbortSignal.timeout(timeLeft(interaction)),
      });
    } catch (error) {
      if (!isAlreadyAcknowledged(error)) {
        throw error;
      }
    }
  }
}
