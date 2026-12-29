import { loadBotToken, parseBridgeEnv, registerDiscordCommands } from '@relay/discord-bridge';
import { type CommandHandler, ExitCode, printLine } from '../cli-context';

export const registerCommands: CommandHandler = async ({ env: raw, stdout, discordApiUrl }) => {
  const env = parseBridgeEnv(raw);
  const commands = await registerDiscordCommands({
    token: await loadBotToken(env),
    applicationId: env.DISCORD_APPLICATION_ID,
    ...(discordApiUrl !== undefined && { apiUrl: discordApiUrl }),
  });
  printLine(stdout, `Zaregistrované príkazy: ${commands.map(({ name }) => name).join(', ')}`);
  printLine(stdout, 'Reštartuj Discord, aby sa zobrazili.');
  return ExitCode.ok;
};
