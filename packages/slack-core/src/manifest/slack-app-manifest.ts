import { EVENT_SCOPES, METHOD_SCOPES } from './slack-scopes';

export const SLACK_APPS_URL = 'https://api.slack.com/apps';

export const SLACK_USER_SCOPES: readonly string[] = [
  ...new Set([...Object.values(METHOD_SCOPES), ...Object.values(EVENT_SCOPES)].flat()),
].sort();

export const SLACK_USER_EVENTS: readonly string[] = Object.keys(EVENT_SCOPES);

export const SLACK_APP_MANIFEST = {
  display_information: { name: 'Relay' },
  oauth_config: { scopes: { user: SLACK_USER_SCOPES } },
  settings: {
    event_subscriptions: { user_events: SLACK_USER_EVENTS },
    org_deploy_enabled: false,
    socket_mode_enabled: true,
    token_rotation_enabled: false,
  },
} as const;

export const slackManifestText = (): string => JSON.stringify(SLACK_APP_MANIFEST, null, 2);

export const slackAppCreationUrl = (): string => {
  const url = new URL(SLACK_APPS_URL);
  url.search = new URLSearchParams({
    new_app: '1',
    manifest_json: JSON.stringify(SLACK_APP_MANIFEST),
  }).toString();
  return url.toString();
};
