import { describe, expect, it } from 'vitest';
import {
  AgentConfigChangeSchema,
  AgentServiceUrlSchema,
  EMPTY_AGENT_OVERVIEW_CONFIG,
  AgentOverviewConfigSchema,
  SshTargetSchema,
} from '../src/domain';

describe('agent overview configuration', () => {
  it.each(['https://agents.example.test', 'http://127.0.0.1:3100', 'http://localhost:3773/mcp'])(
    'accepts %s',
    (url) => {
      expect(AgentServiceUrlSchema.safeParse(url).success).toBe(true);
    },
  );

  it.each([
    'http://agents.example.test',
    'https://user:secret@agents.example.test',
    'https://agents.example.test/?next=1',
    'ftp://127.0.0.1',
    'not an address',
  ])('refuses %s', (url) => {
    expect(AgentServiceUrlSchema.safeParse(url).success).toBe(false);
  });

  it.each(['-oProxyCommand=x', 'box;id', 'a b', ''])('refuses SSH server %j', (host) => {
    expect(SshTargetSchema.safeParse({ host, user: null, port: null }).success).toBe(false);
  });

  it('starts with nothing configured', () => {
    expect(AgentOverviewConfigSchema.parse(EMPTY_AGENT_OVERVIEW_CONFIG)).toEqual({
      t3: null,
      hermes: null,
      paperclip: null,
    });
  });

  it('ties a change to the settings of its own source', () => {
    const change = { source: 't3', config: { baseUrl: 'https://a.test', signInProvider: 'x' } };
    expect(AgentConfigChangeSchema.safeParse(change).success).toBe(false);
  });
});
