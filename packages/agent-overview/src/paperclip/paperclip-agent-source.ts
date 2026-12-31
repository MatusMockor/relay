import type { AgentRun, PaperclipAgentConfig } from '@relay/shared/domain';
import type { AgentSource, AgentSourceReading } from '../core/agent-source';
import { isWithinWindow } from '../core/shown-window';
import { PaperclipClient } from './paperclip-client';
import { connectPaperclip, type PaperclipConnectorOptions } from './paperclip-connector';
import { PaperclipRunHistory } from './paperclip-run-history';
import { finishedAt, toPaperclipRuns } from './paperclip-run-mapper';
import type { PaperclipCompany } from './paperclip-schemas';

export interface PaperclipAgentSourceOptions extends PaperclipConnectorOptions {
  readonly config: PaperclipAgentConfig;
  readonly now?: () => Date;
}

export class PaperclipAgentSource implements AgentSource {
  readonly kind = 'paperclip';
  private readonly history = new PaperclipRunHistory();

  constructor(private readonly options: PaperclipAgentSourceOptions) {}

  async read(signal: AbortSignal): Promise<AgentSourceReading> {
    const link = connectPaperclip(this.options.config.connection, this.options);
    try {
      const client = new PaperclipClient(link.transport, link.origin, signal);
      const companies = (await client.companies()).filter(({ status }) => status !== 'archived');
      this.history.keepOnly(new Set(companies.map(({ id }) => id)));
      const readings = await Promise.all(
        companies.map((company) => this.readCompany(client, company)),
      );
      return {
        runs: readings.flatMap(({ runs }) => runs),
        detail: readings.every(({ isComplete }) => isComplete) ? null : 'Zoznam je skrátený.',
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
    const [cards, live, history, agents] = await Promise.all([
      client.waitingCards(company.id),
      client.liveRuns(company.id),
      this.history.read(client, company.id, now),
      client.agents(company.id),
    ]);
    const shown = history.runs.filter((run) =>
      isWithinWindow({ state: 'failed', updatedAt: finishedAt(run) }, now),
    );
    const issueIds = [...live, ...shown].flatMap(({ issueId }) => (issueId ? [issueId] : []));
    const issues = await client.issues(company.id, [...new Set(issueIds)]);
    const runs = toPaperclipRuns(
      {
        company,
        cards,
        live,
        finished: history.runs,
        issues,
        agentNames: new Map(agents.map((agent) => [agent.id, agent.name])),
      },
      { webUrl: this.options.config.webUrl, now },
    );
    return { runs, isComplete: history.isComplete };
  }
}
