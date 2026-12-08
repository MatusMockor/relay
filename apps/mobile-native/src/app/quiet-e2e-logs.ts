import { E2eQuietLogsExtraSchema } from '@relay/shared';
import { LogBox } from 'react-native';

export interface LogSilencer {
  ignoreAllLogs(value?: boolean): void;
}

export const quietE2eLogs = (extra: unknown, logs: LogSilencer = LogBox): boolean => {
  if (!E2eQuietLogsExtraSchema.safeParse(extra).success) {
    return false;
  }
  logs.ignoreAllLogs();
  return true;
};
