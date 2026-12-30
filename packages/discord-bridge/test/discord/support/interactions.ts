import { CHECK_COMMAND, SELECT_COMMAND } from '../../../src/discord/commands';

export const APPLICATION_ID = '100000000000000001';
export const OWNER_ID = '200000000000000002';
export const STRANGER_ID = '200000000000000009';
export const GUILD_ID = '300000000000000003';
export const CHANNEL_ID = '400000000000000004';
export const PRIVATE_MESSAGE_FLAGS = 32832;

let counter = 0;

export interface SentInteraction {
  id: string;
  token: string;
  payload: Record<string, unknown>;
}

type Fields = Record<string, unknown>;

const interaction = (type: number, fields: Fields): SentInteraction => {
  counter += 1;
  const id = String(500_000_000_000_000_000n + BigInt(counter));
  const token = `token-${counter}_x.y`;
  return {
    id,
    token,
    payload: {
      id,
      token,
      type,
      application_id: APPLICATION_ID,
      guild_id: GUILD_ID,
      channel_id: CHANNEL_ID,
      channel: { id: CHANNEL_ID, type: 0, name: 'general', parent_id: '999' },
      member: { user: { id: OWNER_ID, username: 'owner' }, permissions: '0' },
      authorizing_integration_owners: { '1': OWNER_ID },
      ...fields,
    },
  };
};

export const discordMessage = (id: string, content: string, overrides: Fields = {}): Fields => ({
  id,
  channel_id: CHANNEL_ID,
  type: 0,
  content,
  author: { id: '600', username: 'ian', global_name: 'Ian' },
  attachments: [],
  embeds: [],
  timestamp: '2026-12-29T10:00:00.744000+00:00',
  edited_timestamp: null,
  ...overrides,
});

const messageCommand =
  (name: string) =>
  (message: Fields, overrides: Fields = {}): SentInteraction => {
    const targetId = String(message['id']);
    return interaction(2, {
      data: {
        id: '700',
        name,
        type: 3,
        target_id: targetId,
        resolved: { messages: { [targetId]: message } },
      },
      ...overrides,
    });
  };

export const checkCommand = messageCommand(CHECK_COMMAND);
export const selectCommand = messageCommand(SELECT_COMMAND);
export const unknownCommand = messageCommand('Iný príkaz');

export const click = (
  customId: string,
  values: string[] = [],
  overrides: Fields = {},
): SentInteraction =>
  interaction(3, {
    message: { id: '800', flags: PRIVATE_MESSAGE_FLAGS },
    data: { component_type: values.length === 0 ? 2 : 3, custom_id: customId, values },
    ...overrides,
  });

export const submitModal = (
  customId: string,
  value: string,
  overrides: Fields = {},
  input: Fields = {},
) =>
  interaction(5, {
    message: { id: '800', flags: PRIVATE_MESSAGE_FLAGS },
    data: {
      custom_id: customId,
      components: [
        { type: 18, id: 1, component: { type: 4, id: 2, custom_id: 'path', value, ...input } },
      ],
    },
    ...overrides,
  });
