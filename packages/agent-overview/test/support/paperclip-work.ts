import { AGENT_ID, issueId } from './paperclip-stub';
import { RECENT } from './reading';

export const run = (index: number, status: string, patch = {}) => ({
  id: `run-${String(index)}`,
  agentId: AGENT_ID,
  agentName: 'Robin',
  status,
  issueId: issueId(index),
  createdAt: RECENT,
  startedAt: RECENT,
  finishedAt: null,
  lastOutputAt: null,
  lastEventAt: null,
  execution: null,
  ...patch,
});

export const card = (id: string, patch = {}) => ({
  id,
  sourceKind: 'approval',
  whyNow: 'Approval is pending a board decision.',
  subject: { id: `subject-${id}`, title: `Karta ${id}`, href: `/ACM/approvals/${id}` },
  relatedIssue: null,
  obligationKey: null,
  obligationLeadId: null,
  activityAt: RECENT,
  ...patch,
});
