import type { Clock, Logger } from '@relay/engine';
import type { Timers } from '@relay/local-runtime';
import type { RestartPolicy } from './restart-policy';
import type { ServiceSpawner } from './service-process';

export interface ServiceSupervisorDeps {
  readonly spawner: ServiceSpawner;
  readonly timers: Timers;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly policy?: RestartPolicy;
}
