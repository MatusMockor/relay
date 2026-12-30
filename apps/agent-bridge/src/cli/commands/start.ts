import { loadBridgeConfig, runBridge } from '@relay/discord-bridge';
import { type CommandHandler, ExitCode } from '../cli-context';

export const startBridge: CommandHandler = async (context) => {
  const { clock, stdout, signals, discordApiUrl } = context;
  const config = await loadBridgeConfig(context.env);
  const cause = await runBridge({ config, clock, output: stdout, signals, discordApiUrl });
  return cause.isFatal ? ExitCode.configuration : ExitCode.ok;
};
