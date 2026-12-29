import type { EventEmitter } from 'node:events';
import type { Readable, Writable } from 'node:stream';
import type { Clock } from '@relay/agent-launch';
import { runBridge } from '../composition/run-bridge';
import { ConfigurationError } from '../config/configuration-error';
import { summarizeFailure } from '../discord/log';
import { RELAY_SIGN_IN } from '../discord/view/sign-in-advice';
import { AlreadyRunningError } from '../instance/instance-lock';
import { toBridgeConfig } from './service-config';
import { ServiceInput } from './service-input';
import type { ServiceFailed } from './service-report';

export const ServiceExit = { ok: 0, failed: 1, refused: 78 } as const;
export type ServiceExit = (typeof ServiceExit)[keyof typeof ServiceExit];

export interface ServiceProcess {
  readonly input: Readable;
  readonly output: Writable;
  readonly stops: EventEmitter;
  readonly clock: Clock;
}

type Failure = Omit<ServiceFailed, 'event'>;

const describeFailure = (error: unknown): Failure => {
  if (error instanceof AlreadyRunningError) {
    return { reason: 'already-running', message: error.message };
  }
  if (error instanceof ConfigurationError) {
    return { reason: 'configuration', message: error.message };
  }
  const { name, code } = summarizeFailure(error);
  return { reason: 'crashed', message: String(code ?? name) };
};

export const runService = async (process: ServiceProcess): Promise<ServiceExit> => {
  const { input, output, stops, clock } = process;
  const service = new ServiceInput(input, stops);
  const started = await service.started;
  if (started === null || service.isParentGone) {
    return ServiceExit.ok;
  }
  const { settings, t3Sessions } = started;
  try {
    const cause = await runBridge({
      config: toBridgeConfig(settings),
      clock,
      output,
      signals: stops,
      t3Sessions,
      discordApiUrl: settings.discordApiUrl ?? undefined,
      signInAdvice: RELAY_SIGN_IN,
    });
    return cause.isFatal ? ServiceExit.refused : ServiceExit.ok;
  } catch (error) {
    const failure = describeFailure(error);
    output.write(
      `${JSON.stringify({ time: clock.now().toISOString(), level: 'error', event: 'service-failed', ...failure })}\n`,
    );
    return failure.reason === 'crashed' ? ServiceExit.failed : ServiceExit.refused;
  }
};
