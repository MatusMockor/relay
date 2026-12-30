import { ApplicationIntegrationType, OAuth2Scopes } from '@discordjs/core';

const AUTHORIZE_URL = 'https://discord.com/oauth2/authorize';

export const installLink = (applicationId: string): string => {
  const query = new URLSearchParams({
    client_id: applicationId,
    integration_type: String(ApplicationIntegrationType.UserInstall),
    scope: OAuth2Scopes.ApplicationsCommands,
  });
  return `${AUTHORIZE_URL}?${query.toString()}`;
};
