import {
  ApplicationCommandType,
  ApplicationIntegrationType,
  InteractionContextType,
  type RESTPutAPIApplicationCommandsJSONBody,
} from '@discordjs/core';

export const CHECK_COMMAND = 'Skontrolovať v kóde';
export const SELECT_COMMAND = 'Pridať do výberu';

const messageCommand = (name: string): RESTPutAPIApplicationCommandsJSONBody[number] => ({
  name,
  type: ApplicationCommandType.Message,
  integration_types: [ApplicationIntegrationType.UserInstall],
  contexts: [
    InteractionContextType.Guild,
    InteractionContextType.BotDM,
    InteractionContextType.PrivateChannel,
  ],
});

export const commandRegistration = (): RESTPutAPIApplicationCommandsJSONBody => [
  messageCommand(CHECK_COMMAND),
  messageCommand(SELECT_COMMAND),
];
