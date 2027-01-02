import type { DeskAgent, DeskCompany, DeskInteraction, DeskIssue } from './paperclip-issue';

interface CardPlace {
  readonly company: DeskCompany;
  readonly agents: readonly DeskAgent[];
}

const EXCERPT = 240;

const nameOf = (agents: readonly DeskAgent[], agentId: string | null | undefined) =>
  agents.find(({ id }) => id === agentId)?.name ?? null;

const frameOf = (issue: DeskIssue, agentName: string | null) => ({
  companyId: issue.companyId,
  severity: issue.priority === 'critical' ? 'critical' : 'medium',
  activityAt: issue.updatedAt,
  createdAt: issue.createdAt,
  updatedAt: issue.updatedAt,
  expiresAt: null,
  decideBy: null,
  snoozedUntil: null,
  originAgentName: agentName,
  dismissal: null,
});

const issueSubject = ({ company }: CardPlace, issue: DeskIssue) => ({
  kind: 'issue',
  id: issue.id,
  title: issue.title,
  identifier: issue.identifier,
  status: issue.status,
  href: `/${company.issuePrefix}/issues/${issue.identifier}`,
});

export const reviewCard = (place: CardPlace, issue: DeskIssue) => ({
  ...frameOf(issue, null),
  id: `review:review:${issue.id}`,
  sourceKind: 'review',
  whyNow: 'Issue is in review and assigned to a user.',
  subject: issueSubject(place, issue),
  relatedIssue: null,
  detail: { kind: 'generic', summaryExcerpt: issue.title.slice(0, EXCERPT), images: [] },
});

const firstQuestion = (payload: unknown): string | null => {
  const { questions } = payload as { questions?: readonly { prompt?: string }[] };
  return questions?.[0]?.prompt?.slice(0, EXCERPT) ?? null;
};

const promptOf = (payload: unknown): string | null =>
  (payload as { prompt?: string }).prompt?.slice(0, EXCERPT) ?? null;

const detailOf = ({ kind, payload }: DeskInteraction) => {
  if (kind === 'ask_user_questions') {
    return {
      kind: 'questions',
      questionCount: 1,
      firstQuestionText: firstQuestion(payload),
      images: [],
    };
  }
  if (kind === 'request_confirmation') {
    return {
      kind: 'confirmation',
      promptExcerpt: promptOf(payload),
      isPlanTarget: false,
      images: [],
    };
  }
  return { kind: 'generic', summaryExcerpt: null, images: [] };
};

const LABELS: Readonly<Record<string, string>> = {
  ask_user_questions: 'Questions need answers',
  request_confirmation: 'Confirmation requested',
};

export const interactionCard = (
  place: CardPlace,
  issue: DeskIssue,
  interaction: DeskInteraction,
) => {
  const { id, kind, title, createdByAgentId } = interaction;
  const agentName = nameOf(place.agents, createdByAgentId ?? issue.assigneeAgentId);
  const label = LABELS[kind] ?? 'Interaction needs a decision';
  const { href } = issueSubject(place, issue);
  return {
    ...frameOf(issue, agentName),
    id: `issue_thread_interaction:interaction:${id}`,
    sourceKind: 'issue_thread_interaction',
    whyNow: `${label} on an issue thread.`,
    subject: {
      kind: 'interaction',
      id,
      title: title ?? label,
      identifier: null,
      status: 'pending',
      href: `${href}#interaction-${id}`,
      metadata: { kind, issueId: issue.id, createdByAgentId: createdByAgentId ?? null },
    },
    relatedIssue: issueSubject(place, issue),
    detail: detailOf(interaction),
  };
};
