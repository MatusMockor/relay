import { describe, expect, it } from 'vitest';
import { developmentDiscordApi } from '../../src/main/bootstrap/development-discord-api';

const LOCAL = 'http://127.0.0.1:4010/api';

describe('developmentDiscordApi', () => {
  it('accepts only a fake Discord on this computer in a development build', () => {
    expect(developmentDiscordApi(false, { RELAY_DEV_DISCORD_API_URL: LOCAL })).toBe(LOCAL);
    expect(developmentDiscordApi(false, {})).toBeNull();
    expect(
      developmentDiscordApi(false, { RELAY_DEV_DISCORD_API_URL: 'http://discord.example.test' }),
    ).toBeNull();
    expect(
      developmentDiscordApi(false, { RELAY_DEV_DISCORD_API_URL: 'http://127.0.0.1.example.test' }),
    ).toBeNull();
  });

  it('is ignored in the packaged application', () => {
    expect(developmentDiscordApi(true, { RELAY_DEV_DISCORD_API_URL: LOCAL })).toBeNull();
  });
});
