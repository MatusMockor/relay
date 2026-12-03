import type {
  AiMailToolsEndpoint,
  AiRunnerRegistry,
  Clock,
  TaskSystemAdapterRegistry,
} from '@relay/engine';
import type { GoogleClientConfigSource, LocalEngineExtensions } from '@relay/local-runtime';
import { createTaskSystemRegistry } from '@relay/task-systems';
import { createCalendarAdapters } from './calendar-adapters';
import { calendarFetchEnv } from './calendar-fetch-env';
import { createGoogleCalendarAdapters } from './google-calendar-adapters';
import { googleCalendarEnv } from './google-calendar-env';
import type { PlatformInfrastructure } from './main-infrastructure';

export interface DesktopEngineExtensionsInput {
  readonly platform: PlatformInfrastructure;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly clock: Clock;
  readonly googleClient: GoogleClientConfigSource;
  readonly aiRunners: AiRunnerRegistry;
  readonly taskSystems?: TaskSystemAdapterRegistry;
  readonly mailTools: AiMailToolsEndpoint | null;
}

export const createDesktopEngineExtensions = (
  input: DesktopEngineExtensionsInput,
): LocalEngineExtensions => {
  const { platform } = input;
  const googleCalendar = googleCalendarEnv(input.env);
  return {
    aiRunnerRegistry: input.aiRunners,
    calendar: createCalendarAdapters(platform.calendarFeeds, calendarFetchEnv(input.env)),
    googleCalendar: createGoogleCalendarAdapters({
      configSource: input.googleClient,
      credentials: platform.googleCalendarCredentials,
      clock: input.clock,
      ...googleCalendar.adapters,
    }),
    taskSystems: {
      registry: input.taskSystems ?? createTaskSystemRegistry(),
      secrets: platform.taskSystemSecrets,
    },
    mailTools: input.mailTools,
    ...googleCalendar.engine,
  };
};
