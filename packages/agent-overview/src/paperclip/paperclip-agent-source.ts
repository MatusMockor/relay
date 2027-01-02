import type { AgentRun, PaperclipAgentConfig } from '@relay/shared/domain';
import type { AgentSource, AgentSourceReading } from '../core/agent-source';
import { isWithinWindow } from '../core/shown-window';
import { LIVE_LIMIT, PaperclipClient } from './paperclip-client';
import { connectPaperclip, type PaperclipConnectorOptions } from './paperclip-connector';
import { PaperclipIssueBook } from './paperclip-issue-book';
import { PaperclipReviewRounds } from './paperclip-review-rounds';
import { PaperclipRunHistory } from './paperclip-run-history';
import { toPaperclipRuns } from './paperclip-run-mapper';
import type { PaperclipCompany } from './paperclip-schemas';
import { endedAt } from './paperclip-endings';

export interface PaperclipAgentSourceOptions extends PaperclipConnectorOptions {
  readonly config: PaperclipAgentConfig;
  readonly now?: () => Date;
}

export class PaperclipAgentSource implements AgentSource {
  readonly kind = 'paperclip';
  private readonly history = new PaperclipRunHistory();
  private readonly issues = new PaperclipIssueBook();
  private readonly reviews = new PaperclipReviewRounds();

  constructor(private readonly options: PaperclipAgentSourceOptions) {}

  async read(signal: AbortSignal): Promise<AgentSourceReading> {
    const link = connectPaperclip(this.options.config.connection, this.options);
    try {
      const client = new PaperclipClient(link.transport, link.origin, signal);
      const companies = (await client.companies()).filter(({ status }) => status !== 'archived');
      const companyIds = new Set(companies.map(({ id }) => id));
      this.history.keepOnly(companyIds);
      this.issues.keepOnly(companyIds);
      this.reviews.keepOnly(companyIds);
      const readings = await Promise.all(
        companies.map((company) => this.readCompany(client, company)),
      );
      const limited = readings.some(({ isComplete }) => !isComplete);
      return {
        runs: readings.flatMap(({ runs }) => runs),
        detail: limited ? 'Zoznam je skrátený.' : null,
        limited,
      };
    } finally {
      link.close();
    }
  }

  private async readCompany(
    client: PaperclipClient,
    company: PaperclipCompany,
  ): Promise<{ runs: AgentRun[]; isComplete: boolean }> {
    const now = this.options.now?.() ?? new Date();
    const [waiting, live, history, agents] = await Promise.all([
      client.waitingCards(company.id),
      client.liveRuns(company.id),
      this.history.read(client, company.id, now),
      client.agents(company.id),
    ]);
    const finished = await this.history.follow(client, company.id, live);
    const shown = finished.filter((run) =>
      isWithinWindow({ state: 'failed', updatedAt: endedAt(run) }, now),
    );
    const issueIds = [...live, ...shown].flatMap(({ issueId }) => (issueId ? [issueId] : []));
    const { issues, unresolved } = await this.issues.read(client, company.id, issueIds, now);
    const runs = toPaperclipRuns(
      {
        company,
        cards: waiting.cards,
        live,
        finished,
        issues,
        unresolvedIssues: unresolved,
        reviews: this.reviews.follow(company.id, waiting),
        agentNames: new Map(agents.map((agent) => [agent.id, agent.name])),
      },
      { webUrl: this.options.config.webUrl, now },
    );
    const isUnsure = issueIds.some((id) => unresolved.has(id));
    const isComplete =
      waiting.isComplete && history.isComplete && live.length < LIVE_LIMIT && !isUnsure;
    return { runs, isComplete };
  }
}
