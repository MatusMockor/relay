import { randomUUID } from 'node:crypto';
import { AGENT_ID } from '@relay/agent-overview/testing';
import type { AgentWorld } from '../agents/agent-world';
import { minutesAgo } from '../agents/paperclip/paperclip-issue';
import { READY_AGENT } from '../agent-work/work-world';
import { FIRST } from './farm-texts';

export const EXPIRES_IN_MINUTES = 25;

const card = (sourceKind: string, title: string, minutes: number, more: object) => ({
  id: `${sourceKind}:${randomUUID()}`,
  sourceKind,
  subject: {
    kind: sourceKind === 'decision' ? 'decision' : 'issue',
    id: randomUUID(),
    title,
    identifier: null,
    href: null,
    metadata: { originAgentId: AGENT_ID },
  },
  relatedIssue: null,
  originAgentName: READY_AGENT.name,
  severity: 'medium',
  expiresAt: null,
  decideBy: null,
  activityAt: minutesAgo(minutes),
  createdAt: minutesAgo(minutes),
  updatedAt: minutesAgo(minutes),
  detail: { kind: 'generic', summaryExcerpt: title, images: [] },
  ...more,
});

export const askFirst = ({ paperclip }: AgentWorld): string => {
  const expiresAt = minutesAgo(-EXPIRES_IN_MINUTES);
  paperclip.cards = [
    card('blocker_attention', FIRST.urgent, 5, {
      severity: 'high',
      whyNow: 'Blocks 2 tasks and needs human attention.',
    }),
    card('decision', FIRST.expiring, 3, {
      expiresAt,
      whyNow: 'An agent decision is waiting for a board response.',
    }),
  ];
  return expiresAt;
};
