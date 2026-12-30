import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerDiscordCommands } from '../../src/discord';
import { BlockedDiscordRequestError, createGuardedRest } from '../../src/discord/rest/guarded-rest';
import {
  currentApplicationRoute,
  gatewayDiscoveryRoute,
  interactionRoutes,
} from '../../src/discord/rest/route-policy';
import { FakeDiscord } from './support/fake-discord';
import { APPLICATION_ID, CHANNEL_ID } from './support/interactions';

const PATH_INPUT = {
  type: 4,
  custom_id: 'path',
  style: 1,
  required: true,
  max_length: 1024,
  value: '/work',
};
const PATH_FIELD = { type: 18, label: 'x', component: PATH_INPUT };
const PATH_MODAL = {
  custom_id: `pick:${'a'.repeat(16)}:1:add-path-entered`,
  title: 'x',
  components: [PATH_FIELD],
};
const { value: _value, ...EMPTY_INPUT } = PATH_INPUT;
const modalWith = (component: object) => ({
  type: 9,
  data: { ...PATH_MODAL, components: [{ ...PATH_FIELD, component }] },
});
const PRIVATE = { flags: 64, components: [] };

describe('Discord REST allowlist', () => {
  const discord = new FakeDiscord();

  beforeEach(() => discord.listen());
  afterEach(() => discord.close());

  const rest = () =>
    createGuardedRest({
      token: 'fake',
      apiUrl: discord.apiUrl,
      policy: interactionRoutes(APPLICATION_ID),
    });

  it.each([
    ['post', `/channels/${CHANNEL_ID}/messages`, { content: 'x' }],
    ['patch', `/channels/${CHANNEL_ID}/messages/1`, { content: 'x' }],
    ['post', `/channels/${CHANNEL_ID}/threads`, { name: 'x' }],
    ['post', '/users/@me/channels', { recipient_id: '1' }],
    ['post', `/webhooks/${APPLICATION_ID}/token`, PRIVATE],
    ['post', `/webhooks/${APPLICATION_ID}/token/messages/@original`, PRIVATE],
    ['patch', `/webhooks/${APPLICATION_ID}/token/messages/123`, PRIVATE],
    ['patch', '/webhooks/999/token/messages/@original', PRIVATE],
    ['patch', `/webhooks/${APPLICATION_ID}/../../channels/1/messages/@original`, PRIVATE],
    ['patch', `/webhooks/${APPLICATION_ID}/%2e%2e/messages/@original`, PRIVATE],
    ['delete', `/webhooks/${APPLICATION_ID}/token/messages/@original`, undefined],
    ['post', '/interactions/1/token/callback', { type: 4, data: { content: 'x' } }],
    ['post', '/interactions/1/token/callback', { type: 4, data: { flags: 32768 } }],
    ['post', '/interactions/1/token/callback', { type: 5 }],
    ['post', '/interactions/1/token/callback', { type: 5, data: { flags: 0 } }],
    ['post', '/interactions/1/token/callback', { type: 9, data: { title: 'x' } }],
    ['post', '/interactions/1/token/callback', { type: 9, data: { ...PATH_MODAL, flags: 0 } }],
    [
      'post',
      '/interactions/1/token/callback',
      { type: 9, data: { ...PATH_MODAL, custom_id: 'x' } },
    ],
    [
      'post',
      '/interactions/1/token/callback',
      { type: 9, data: { ...PATH_MODAL, components: [PATH_FIELD, PATH_FIELD] } },
    ],
    ['post', '/interactions/1/token/callback', undefined],
    ['put', `/applications/${APPLICATION_ID}/guilds/1/commands`, []],
    ['post', `/applications/${APPLICATION_ID}/commands`, {}],
    ['put', '/applications/999/commands', []],
    ['get', '/gateway/bot', undefined],
    ['get', '/users/@me', undefined],
    ['get', '/applications/@me', undefined],
  ] as const)('blocks %s %s with body %j', async (method, path, body) => {
    const request = rest()[method](path, body === undefined ? {} : { body });

    await expect(request).rejects.toBeInstanceOf(BlockedDiscordRequestError);
    expect(discord.requests).toEqual([]);
  });

  it.each([
    { custom_id: 'other' },
    { type: 3 },
    { style: 2 },
    { required: false },
    { max_length: 4000 },
    { value: 1 },
    { placeholder: 'x' },
  ])('blocks a window whose field has %j', async (change) => {
    const body = modalWith({ ...PATH_INPUT, ...change });

    await expect(rest().post('/interactions/1/token/callback', { body })).rejects.toBeInstanceOf(
      BlockedDiscordRequestError,
    );
  });

  it.each([
    ['post', '/interactions/1/token/callback', modalWith(EMPTY_INPUT)],
    ['post', '/interactions/1/token/callback', { type: 4, data: { flags: 32832 } }],
    ['post', '/interactions/1/token/callback', { type: 5, data: { flags: 64 } }],
    ['post', '/interactions/1/token/callback', { type: 6 }],
    ['post', '/interactions/1/token/callback', { type: 7, data: { components: [] } }],
    ['post', '/interactions/1/token/callback', { type: 9, data: PATH_MODAL }],
    ['patch', `/webhooks/${APPLICATION_ID}/token/messages/@original`, { components: [] }],
    ['put', `/applications/${APPLICATION_ID}/commands`, []],
  ] as const)('lets %s %s with body %j through', async (method, path, body) => {
    const before = discord.requests.length;

    await rest()[method](path, { body });

    expect(discord.requests.slice(before)).toMatchObject([{ method: method.toUpperCase(), path }]);
  });

  it('gives the gateway connection a single read-only route', async () => {
    const gateway = createGuardedRest({
      token: 'fake',
      apiUrl: discord.apiUrl,
      policy: gatewayDiscoveryRoute,
    });

    await expect(gateway.get('/gateway/bot')).resolves.toMatchObject({ shards: 1 });
    await expect(
      gateway.post(`/channels/${CHANNEL_ID}/messages`, { body: { content: 'x' } }),
    ).rejects.toBeInstanceOf(BlockedDiscordRequestError);
  });

  it.each([
    ['patch', '/applications/@me'],
    ['get', `/applications/${APPLICATION_ID}`],
    ['get', '/applications/@me/commands'],
    ['get', '/gateway/bot'],
    ['put', `/applications/${APPLICATION_ID}/commands`],
  ] as const)('gives the setup only the current application, not %s %s', async (method, path) => {
    const setup = createGuardedRest({
      token: 'fake',
      apiUrl: discord.apiUrl,
      policy: currentApplicationRoute,
    });

    await expect(setup.get('/applications/@me')).resolves.toBeDefined();
    const before = discord.requests.length;
    await expect(setup[method](path)).rejects.toBeInstanceOf(BlockedDiscordRequestError);
    expect(discord.requests).toHaveLength(before);
  });

  it('registers exactly the two user-installed message commands', async () => {
    const before = discord.requests.length;

    const registered = await registerDiscordCommands({
      token: 'fake',
      applicationId: APPLICATION_ID,
      apiUrl: discord.apiUrl,
    });

    expect(registered.map(({ name }) => name)).toEqual(['Skontrolovať v kóde', 'Pridať do výberu']);
    expect(discord.requests.slice(before)).toEqual([
      {
        method: 'PUT',
        path: `/applications/${APPLICATION_ID}/commands`,
        authorization: 'Bot fake',
        body: [
          { name: 'Skontrolovať v kóde', type: 3, integration_types: [1], contexts: [0, 1, 2] },
          { name: 'Pridať do výberu', type: 3, integration_types: [1], contexts: [0, 1, 2] },
        ],
      },
    ]);
  });
});
