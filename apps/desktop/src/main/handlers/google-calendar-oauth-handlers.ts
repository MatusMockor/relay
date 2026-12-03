import type { IpcInvokeHandlers } from '@relay/local-runtime/ipc';
import type { GoogleCalendarOAuthCoordinator } from '../oauth/google-calendar-oauth-coordinator';

export const createGoogleCalendarOAuthHandlers = (
  coordinator: GoogleCalendarOAuthCoordinator,
): IpcInvokeHandlers => ({
  'oauth.google.authorizeCalendar': (input) => coordinator.authorize(input),
});
