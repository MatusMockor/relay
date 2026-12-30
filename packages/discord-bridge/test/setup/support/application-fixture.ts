import { APPLICATION_ID, OWNER_ID } from '../../discord/support/interactions';

export const TEAM = { id: '600000000000000006', name: 'Testovací tím' };

export const applicationResponse = (
  fields: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> => ({
  id: APPLICATION_ID,
  name: 'Môj most',
  icon: null,
  description: '',
  bot_public: false,
  bot_require_code_grant: false,
  verify_key: 'fake',
  owner: { id: OWNER_ID, username: 'jana', global_name: 'Jana', avatar: null },
  team: null,
  flags: 0,
  interactions_endpoint_url: null,
  integration_types_config: { '1': {} },
  ...fields,
});
