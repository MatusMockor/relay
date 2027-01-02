import { interactionCard, reviewCard } from './desk-cards';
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
    const company = this.company(companyId);
    if (company === undefined) {
      return [];
    }
    const place = { company, agents: company.agents };
    const issues = this.issuesOf(companyId);
    const reviews = issues
      .filter(({ status, assigneeUserId }) => status === 'in_review' && assigneeUserId !== null)
      .map((issue) => reviewCard(place, issue));
    const questions = issues.flatMap((issue) =>
      issue.interactions
        .filter(({ status }) => status === 'pending')
        .map((interaction) => interactionCard(place, issue, interaction)),
    );
    return [...this.cards, ...reviews, ...questions];
  }
}
