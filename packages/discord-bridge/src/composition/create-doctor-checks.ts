import type { Clock, T3SessionStore } from '@relay/agent-launch';
import type { BridgeConfig } from '../config/bridge-config';
import { databaseCheck } from '../doctor/database-check';
import { discordCheck } from '../doctor/discord-check';
import type { DoctorAdvice } from '../doctor/doctor-advice';
import type { DoctorCheck } from '../doctor/doctor-check';
import { machinesCheck } from '../doctor/machines-check';
import { t3SessionCheck } from '../doctor/t3-session-check';
import { createT3Services } from './create-t3-services';

const DIRECTORY_ANSWER_MS = 15_000;

export interface DoctorChecksOptions {
  readonly config: BridgeConfig;
  readonly clock: Clock;
  readonly t3Sessions?: T3SessionStore;
  readonly advice?: DoctorAdvice;
  readonly discordApiUrl?: string | undefined;
}

export const createDoctorChecks = (options: DoctorChecksOptions): readonly DoctorCheck[] => {
  const { config, clock, t3Sessions, advice, discordApiUrl } = options;
  const { sessions, directory } = createT3Services({
    config,
    clock,
    t3Sessions,
    answerWithinMs: DIRECTORY_ANSWER_MS,
  });
  return [
    databaseCheck(config),
    discordCheck({ config, clock, apiUrl: discordApiUrl }),
    t3SessionCheck(sessions, advice),
    machinesCheck(directory, advice),
  ];
};
