import { InteractionType } from '@discordjs/core';
import { summarizeFailure, type DiscordLog } from '../log';
import type { InteractionApi } from '../rest/interaction-api';
import { textBlock } from '../view/components';
import {
  invokingUserId,
  refuseAccess,
  type AccessPolicy,
  type AccessRefusal,
} from './access-guard';
import type { CommandRouter } from './command-router';
import type { ComponentRouter } from './component-router';
import {
  ComponentClickSchema,
  InteractionEnvelopeSchema,
  MessageCommandSchema,
  ModalSubmitSchema,
  type InteractionEnvelope,
} from './interaction-schema';

export interface InteractionHandlerDependencies {
  access: AccessPolicy;
  api: InteractionApi;
  commands: CommandRouter;
  components: ComponentRouter;
  log: DiscordLog;
}

const REFUSAL_TEXT = 'Táto aplikácia je súkromná.';
const MALFORMED_TEXT = 'Tejto požiadavke z Discordu nerozumiem. Skús to znova.';

export class InteractionHandler {
  constructor(private readonly dependencies: InteractionHandlerDependencies) {}

  async handle(payload: unknown): Promise<void> {
    const { access, log } = this.dependencies;
    const envelope = InteractionEnvelopeSchema.safeParse(payload);
    if (!envelope.success) {
      log.write({ event: 'interaction-malformed', interactionId: null });
      return;
    }
    const interaction = envelope.data;
    try {
      const refusal = refuseAccess(interaction, access);
      if (refusal !== null) {
        await this.refuse(interaction, refusal);
        return;
      }
      await this.route(interaction, payload);
    } catch (error) {
      log.write({
        event: 'interaction-failed',
        interactionId: interaction.id,
        failure: summarizeFailure(error),
      });
    }
  }

  private async refuse(interaction: InteractionEnvelope, reason: AccessRefusal): Promise<void> {
    const { api, log } = this.dependencies;
    log.write({
      event: 'interaction-refused',
      interactionId: interaction.id,
      userId: invokingUserId(interaction),
      applicationId: interaction.application_id,
      reason,
    });
    await api.reply(interaction, [textBlock(REFUSAL_TEXT)]);
  }

  private async route(interaction: InteractionEnvelope, payload: unknown): Promise<void> {
    const { commands, components } = this.dependencies;
    if (interaction.type === InteractionType.ApplicationCommand) {
      const command = MessageCommandSchema.safeParse(payload);
      await (command.success
        ? commands.handle(interaction, command.data)
        : this.rejectMalformed(interaction));
      return;
    }
    if (interaction.type === InteractionType.MessageComponent) {
      const click = ComponentClickSchema.safeParse(payload);
      await (click.success
        ? components.handle(interaction, click.data)
        : this.rejectMalformed(interaction));
      return;
    }
    if (interaction.type === InteractionType.ModalSubmit) {
      const submit = ModalSubmitSchema.safeParse(payload);
      await (submit.success
        ? components.handle(interaction, submit.data)
        : this.rejectMalformed(interaction));
      return;
    }
    await this.rejectMalformed(interaction);
  }

  private async rejectMalformed(interaction: InteractionEnvelope): Promise<void> {
    const { api, log } = this.dependencies;
    log.write({ event: 'interaction-malformed', interactionId: interaction.id });
    await api.reply(interaction, [textBlock(MALFORMED_TEXT)]);
  }
}
