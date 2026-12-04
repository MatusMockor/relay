import type { ImapSmtpSettings, ServerEndpoint } from '@relay/shared';

export type ConnectionSecurity = 'tls' | 'starttls';

export interface ServerSecurity {
  readonly imap: ConnectionSecurity;
  readonly smtp: ConnectionSecurity;
}

export const DEFAULT_SERVER_SECURITY: ServerSecurity = { imap: 'tls', smtp: 'tls' };

const securityOf = (endpoint: ServerEndpoint): ConnectionSecurity =>
  endpoint.secure ? 'tls' : 'starttls';

export const securityOfSettings = (settings: ImapSmtpSettings): ServerSecurity => ({
  imap: securityOf(settings.imap),
  smtp: securityOf(settings.smtp),
});
