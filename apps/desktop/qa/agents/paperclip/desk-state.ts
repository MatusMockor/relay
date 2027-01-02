import type { DeskAgent, DeskCompany, DeskIssue, DeskRun } from './paperclip-issue';

export class DeskState {
  readonly companies: DeskCompany[] = [];
  readonly issues: DeskIssue[] = [];
  cards: unknown[] = [];
  hidesRequestIds = false;

  issue(reference: string): DeskIssue | undefined {
    return this.issues.find(({ id, identifier }) => id === reference || identifier === reference);
  }

  issuesOf(companyId: string): DeskIssue[] {
    return this.issues.filter((issue) => issue.companyId === companyId);
  }

  agent(agentId: string): DeskAgent | undefined {
    return this.companies.flatMap(({ agents }) => agents).find(({ id }) => id === agentId);
  }

  company(companyId: string): DeskCompany | undefined {
    return this.companies.find(({ id }) => id === companyId);
  }

  runsOf(companyId: string): (DeskRun & { readonly issueId: string })[] {
    return this.issuesOf(companyId)
      .flatMap((issue) => issue.runs.map((run) => ({ ...run, issueId: issue.id })))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }

  run(runId: string): DeskRun | undefined {
    return this.issues.flatMap(({ runs }) => runs).find(({ id }) => id === runId);
  }

  cardsOf(companyId: string): unknown[] {
    const prefix = this.company(companyId)?.issuePrefix ?? '';
    const reviews = this.issuesOf(companyId)
      .filter(({ status, assigneeUserId }) => status === 'in_review' && assigneeUserId !== null)
      .map((issue) => ({
        id: `review:review:${issue.id}`,
        sourceKind: 'review',
        whyNow: 'Issue is in review and assigned to a user.',
        subject: {
          kind: 'issue',
          id: issue.id,
          title: issue.title,
          identifier: issue.identifier,
          href: `/${prefix}/issues/${issue.identifier}`,
        },
        relatedIssue: null,
        activityAt: issue.updatedAt,
      }));
    const questions = this.issuesOf(companyId).flatMap((issue) =>
      issue.interactions
        .filter(({ status }) => status === 'pending')
        .map(({ id, kind, title }) => ({
          id: `issue_thread_interaction:interaction:${id}`,
          sourceKind: 'issue_thread_interaction',
          whyNow: 'Issue interaction is pending a board/user response.',
          subject: {
            kind: 'interaction',
            id,
            title,
            identifier: null,
            href: `/${prefix}/issues/${issue.identifier}#interaction-${id}`,
            metadata: { kind, issueId: issue.id },
          },
          relatedIssue: { id: issue.id, title: issue.title, identifier: issue.identifier },
          activityAt: issue.updatedAt,
        })),
    );
    return [...this.cards, ...reviews, ...questions];
  }
}
