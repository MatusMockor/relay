import type { AgentOverview } from '@relay/shared';
import { agentRun, agentSnapshot } from './agent-bridge';

export const agentsFixture = (): AgentOverview => [
  agentSnapshot({
    source: 't3',
    runs: [
      agentRun({ source: 't3', id: 'done', state: 'done' }),
      agentRun({ source: 't3', id: 'busy', state: 'working' }),
      agentRun({
        source: 't3',
        id: 'older-question',
        state: 'needsMe',
        project: 'Plamienka',
        machine: 'Notebook',
        detail: 'Čaká na odpoveď alebo schválenie',
        updatedAt: '2026-12-29T08:00:00.000Z',
      }),
    ],
  }),
  agentSnapshot({ source: 'hermes', status: 'signInRequired', detail: 'Prihlásenie vypršalo.' }),
  agentSnapshot({
    source: 'paperclip',
    runs: [
      agentRun({ source: 'paperclip', id: 'broken', state: 'failed', url: null }),
      agentRun({
        source: 'paperclip',
        id: 'newer-question',
        state: 'needsMe',
        urgent: true,
        updatedAt: '2026-12-29T09:00:00.000Z',
      }),
    ],
  }),
];
