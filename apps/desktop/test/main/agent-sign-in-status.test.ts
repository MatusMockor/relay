import { EMPTY_AGENT_OVERVIEW_CONFIG } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import {
  type AgentSignInFacts,
  signInStates,
} from '../../src/main/agent-overview/agent-sign-in-status';

const NOW = new Date('2026-01-02T09:00:00.000Z');
const LATER = '2026-01-02T10:00:00.000Z';
const MCP_URL = 'https://t3.example.test/mcp';
const HERMES_URL = 'https://hermes.example.test';

const facts = (patch: Partial<AgentSignInFacts> = {}): AgentSignInFacts => ({
  config: {
    ...EMPTY_AGENT_OVERVIEW_CONFIG,
    t3: { mcpUrl: MCP_URL, webUrl: 'https://web.example.test', machineName: null },
    hermes: { baseUrl: HERMES_URL, signInProvider: 'sample' },
  },
  t3: { mcpUrl: MCP_URL, accessToken: 'a', expiresAt: LATER },
  hermes: { baseUrl: HERMES_URL, provider: 'sample', accessToken: 'a', refreshToken: 'r' },
  overview: [],
  now: NOW,
  ...patch,
});

const refused = (source: 't3' | 'hermes') => ({
  source,
  status: 'signInRequired' as const,
  detail: null,
  runs: [],
  limited: false,
  checkedAt: NOW.toISOString(),
});

describe('signInStates', () => {
  it('reports valid sign-ins', () => {
    expect(signInStates(facts())).toEqual({
      t3: { status: 'signedIn', expiresAt: LATER },
      hermes: { status: 'signedIn', expiresAt: null },
    });
  });

  it('reports an expired token before any source was read', () => {
    expect(signInStates(facts({ now: new Date(LATER) })).t3.status).toBe('expired');
  });

  it('reports a sign-in the service refuses', () => {
    const states = signInStates(facts({ overview: [refused('t3'), refused('hermes')] }));
    expect([states.t3.status, states.hermes.status]).toEqual(['expired', 'expired']);
  });

  it('is signed out without tokens or with tokens for another address', () => {
    const other = { mcpUrl: 'https://other.test/mcp', accessToken: 'a', expiresAt: LATER };
    const states = signInStates(facts({ t3: other, hermes: null, overview: [refused('t3')] }));
    expect([states.t3.status, states.hermes.status]).toEqual(['signedOut', 'signedOut']);
  });
});
