import type { ServiceReport } from '@relay/discord-bridge';
import type { LogContext } from '@relay/engine';

export const loggedFields = (report: ServiceReport): LogContext => {
  if (report.event !== 'service-failed') {
    return { report };
  }
  return { report: { event: report.event, reason: report.reason } };
};
