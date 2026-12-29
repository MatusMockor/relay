import { ApplicationFlags, ApplicationIntegrationType } from '@discordjs/core';
import type { CurrentApplication } from '../discord';
import type { ApplicationSetting, SettingConcern } from './application-inspector';

const PRIVILEGED_INTENTS =
  ApplicationFlags.GatewayPresence |
  ApplicationFlags.GatewayPresenceLimited |
  ApplicationFlags.GatewayGuildMembers |
  ApplicationFlags.GatewayGuildMembersLimited |
  ApplicationFlags.GatewayMessageContent |
  ApplicationFlags.GatewayMessageContentLimited;

type Review = (application: CurrentApplication) => boolean | null;

const allowsInstall = (
  { integration_types_config: config }: CurrentApplication,
  type: ApplicationIntegrationType,
): boolean | null => {
  if (config === undefined || config === null) {
    return null;
  }
  return String(type) in config;
};

const negated = (value: boolean | null): boolean | null => (value === null ? null : !value);

const REVIEWS: Readonly<Record<ApplicationSetting, Review>> = {
  'user-install': (application) =>
    allowsInstall(application, ApplicationIntegrationType.UserInstall),
  'guild-install': (application) =>
    negated(allowsInstall(application, ApplicationIntegrationType.GuildInstall)),
  'public-bot': ({ bot_public: isPublic }) => negated(isPublic ?? null),
  'privileged-intents': ({ flags }) =>
    flags === undefined ? null : (flags & PRIVILEGED_INTENTS) === 0,
  'interactions-endpoint': ({ interactions_endpoint_url: url }) =>
    url === undefined ? null : url === null || url === '',
};

const SETTINGS: readonly ApplicationSetting[] = [
  'interactions-endpoint',
  'user-install',
  'guild-install',
  'public-bot',
  'privileged-intents',
];

export const reviewSettings = (application: CurrentApplication): SettingConcern[] =>
  SETTINGS.flatMap((setting): SettingConcern[] => {
    const isRight = REVIEWS[setting](application);
    if (isRight === true) {
      return [];
    }
    return [{ setting, state: isRight === null ? 'unverified' : 'wrong' }];
  });
