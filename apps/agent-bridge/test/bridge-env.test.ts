import { describe, expect, it } from 'vitest';
import { parseBridgeEnv } from '../src/config/bridge-env';

const TOKEN = 'test-bot-token';

const valid = {
  DISCORD_APPLICATION_ID: '100000000000000001',
  DISCORD_OWNER_ID: '100000000000000002',
  DISCORD_BOT_TOKEN: TOKEN,
  AGENT_BRIDGE_DATA_DIR: '/var/lib/agent-bridge',
};

describe('parseBridgeEnv', () => {
  it('fills the default T3 address and ignores unrelated variables', () => {
    expect(parseBridgeEnv({ ...valid, PATH: '/usr/bin' })).toEqual({
      ...valid,
      T3_MCP_URL: 'http://127.0.0.1:3773/mcp',
    });
  });

  it('accepts a token file and treats empty values as missing', () => {
    const env = parseBridgeEnv({
      ...valid,
      DISCORD_BOT_TOKEN: '',
      DISCORD_BOT_TOKEN_FILE: '/run/secrets/bot-token',
      AGENT_BRIDGE_STYLE_FILE: '',
    });
    expect(env.DISCORD_BOT_TOKEN).toBeUndefined();
    expect(env.DISCORD_BOT_TOKEN_FILE).toBe('/run/secrets/bot-token');
    expect(env.AGENT_BRIDGE_STYLE_FILE).toBeUndefined();
  });

  it.each([
    'http://localhost:4000/mcp',
    'http://127.0.0.1:4000/mcp',
    'http://[::1]:4000/mcp',
    'https://t3.example.test/mcp',
  ])('accepts the T3 address %s', (url) => {
    expect(parseBridgeEnv({ ...valid, T3_MCP_URL: url }).T3_MCP_URL).toBe(url);
  });

  it.each([
    ['DISCORD_APPLICATION_ID', undefined],
    ['DISCORD_APPLICATION_ID', 'my-app'],
    ['DISCORD_OWNER_ID', undefined],
    ['DISCORD_OWNER_ID', 'owner'],
    ['DISCORD_BOT_TOKEN', undefined],
    ['DISCORD_BOT_TOKEN_FILE', 'relative/token'],
    ['T3_MCP_URL', 'not a url'],
    ['T3_MCP_URL', 'ftp://127.0.0.1/mcp'],
    ['T3_MCP_URL', 'http://t3.example.test/mcp'],
    ['AGENT_BRIDGE_DATA_DIR', undefined],
    ['AGENT_BRIDGE_DATA_DIR', 'data'],
    ['AGENT_BRIDGE_STYLE_FILE', 'style.md'],
  ])('rejects %s set to %s', (name, value) => {
    expect(() => parseBridgeEnv({ ...valid, [name]: value })).toThrow(`${name}: `);
  });

  it('rejects two token sources without printing the token', () => {
    const both = { ...valid, DISCORD_BOT_TOKEN_FILE: '/run/secrets/bot-token' };
    expect(() => parseBridgeEnv(both)).toThrow(
      /^(?!.*test-bot-token).*DISCORD_BOT_TOKEN: set either this or DISCORD_BOT_TOKEN_FILE/,
    );
  });
});
