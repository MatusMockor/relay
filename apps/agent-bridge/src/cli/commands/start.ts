import { createBridgeApp } from '../../composition/create-bridge-app';
import { loadBridgeConfig } from '../../config/bridge-config';
import { JsonLineLog } from '../../logging';
import { StopRequest } from '../../runtime/stop-request';
import { type CommandHandler, ExitCode } from '../cli-context';

export const startBridge: CommandHandler = async (context) => {
  const { clock, stdout, signals, discordApiUrl } = context;
  const config = await loadBridgeConfig(context.env);
  const log = new JsonLineLog(stdout, clock);
  const stopRequest = new StopRequest(signals);
  try {
    const app = await createBridgeApp({
      config,
      clock,
      log,
      onFatal: (reason) => {
        stopRequest.stop({ reason, isFatal: true });
      },
      ...(discordApiUrl !== undefined && { discordApiUrl }),
    });
    const cause = await app.run(stopRequest.requested);
    return cause.isFatal ? ExitCode.configuration : ExitCode.ok;
  } finally {
    stopRequest.dispose();
  }
};
