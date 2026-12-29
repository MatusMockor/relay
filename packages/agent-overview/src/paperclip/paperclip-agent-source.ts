import type { AgentRun, PaperclipAgentConfig } from '@relay/shared/domain';
import type { AgentSource, AgentSourceReading } from '../core/agent-source';
import { PaperclipClient } from './paperclip-client';
import { connectPaperclip, type PaperclipConnectorOptions } from './paperclip-connector';
import { toPaperclipRuns } from './paperclip-run-mapper';
import type { PaperclipCompany } from './paperclip-schemas';

export interface PaperclipAgentSourceOptions extends PaperclipConnectorOptions {
  readonly config: PaperclipAgentConfig;
  readonly now?: () => Date;
}

export class PaperclipAgentSource implements AgentSource {
  readonly kind = 'paperclip';

  constructor(private readonly options: PaperclipAgentSourceOptions) {}

  async read(signal: AbortSignal): Promise<AgentSourceReading> {
    const link = connectPaperclip(this.options.config.connection, this.options);
    try {
      const client = new PaperclipClient(link.transport, link.origin, signal);
      const companies = await client.companies();
      const runs = await Promise.all(
        companies
          .filter((company) => company.status !== 'archived')
          .map((company) => this.readCompany(client, company)),
      );
      return { runs: runs.flat(), detail: null };
    } finally {
      link.close();
    }
  }

  private async readCompany(
    client: PaperclipClient,
    company: PaperclipCompany,
  ): Promise<AgentRun[]> {
    const [cards, live, finished, agents] = await Promise.all([
      client.waitingCards(company.id),
      client.liveRuns(company.id),
      client.finishedRuns(company.id),
      client.agents(company.id),
    ]);
    const issueIds = [...live, ...finished].flatMap(({ issueId }) => (issueId ? [issueId] : []));
    const issues = await client.issues(company.id, [...new Set(issueIds)]);
    return toPaperclipRuns(
      {
        company,
        cards,
        live,
        finished,
        issues,
        agentNames: new Map(agents.map((agent) => [agent.id, agent.name])),
      },
      { webUrl: this.options.config.webUrl, now: this.options.now?.() ?? new Date() },
    );
  }
}
