import {
  InteractionResponseType,
  MessageFlags,
  Routes,
  type APIInteractionResponse,
  type APIMessageTopLevelComponent,
  type RESTPatchAPIInteractionOriginalResponseJSONBody,
} from '@discordjs/core';
import { DiscordAPIError, type REST } from '@discordjs/rest';

export type MessageView = APIMessageTopLevelComponent[];

export interface InteractionHandle {
  id: string;
  token: string;
}

const CALLBACK_TIMEOUT_MS = 2_500;
const ALREADY_ACKNOWLEDGED = 40060;
const PRIVATE_VIEW_FLAGS: MessageFlags = MessageFlags.Ephemeral | MessageFlags.IsComponentsV2;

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

  async editOriginal({ token }: InteractionHandle, view: MessageView): Promise<void> {
    const body: RESTPatchAPIInteractionOriginalResponseJSONBody = {
      flags: MessageFlags.IsComponentsV2,
      allowed_mentions: { parse: [] },
      components: view,
    };
    await this.rest.patch(Routes.webhookMessage(this.applicationId, token), { body, auth: false });
  }

  private async callback(
    { id, token }: InteractionHandle,
    body: APIInteractionResponse,
  ): Promise<void> {
    try {
      await this.rest.post(Routes.interactionCallback(id, token), {
        body,
        auth: false,
        signal: AbortSignal.timeout(CALLBACK_TIMEOUT_MS),
      });
    } catch (error) {
      if (!isAlreadyAcknowledged(error)) {
        throw error;
      }
    }
  }
}
