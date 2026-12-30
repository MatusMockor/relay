import type { ApplicationSetting } from '../setup/application-inspector';

export type {
  ApplicationSetting,
  InspectionFailure,
  SettingConcern,
} from '../setup/application-inspector';

export const PORTAL_URL = 'https://discord.com/developers/applications';

export const SETTING_PLACES: Readonly<Record<ApplicationSetting, string>> = {
  'interactions-endpoint':
    'General Information > Interactions Endpoint URL: pole vyprázdni, inak príkazy do služby neprídu.',
  'user-install': 'Installation > Installation Contexts: zapni User Install.',
  'guild-install': 'Installation > Installation Contexts: vypni Guild Install.',
  'public-bot':
    'Bot > Public Bot: vypni ho. Ak to portál odmietne, najprv nastav Installation > Install Link na None.',
  'privileged-intents': 'Bot > Privileged Gateway Intents: všetky vypni.',
};
