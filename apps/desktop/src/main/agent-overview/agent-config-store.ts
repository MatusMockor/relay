import type { JsonDocument } from '@relay/local-runtime';
import {
  type AgentConfigChange,
  type AgentOverviewConfig,
  AgentOverviewConfigSchema,
  EMPTY_AGENT_OVERVIEW_CONFIG,
} from '@relay/shared/domain';
import { z } from 'zod';

const { t3, hermes, paperclip } = AgentOverviewConfigSchema.shape;

export const StoredAgentOverviewConfigSchema = z.object({
  t3: t3.catch(null),
  hermes: hermes.catch(null),
  paperclip: paperclip.catch(null),
});

const applyChange = (
  config: AgentOverviewConfig,
  change: AgentConfigChange,
): AgentOverviewConfig => ({ ...config, [change.source]: change.config });

export class AgentConfigStore {
  private pending: Promise<unknown> = Promise.resolve();

  constructor(private readonly file: JsonDocument<AgentOverviewConfig>) {}

  async get(): Promise<AgentOverviewConfig> {
    return (await this.file.read()) ?? EMPTY_AGENT_OVERVIEW_CONFIG;
  }

  apply(change: AgentConfigChange): Promise<AgentOverviewConfig> {
    const next = this.pending.then(async () => {
      const config = applyChange(await this.get(), change);
      await this.file.write(config);
      return config;
    });
    this.pending = next.catch(() => undefined);
    return next;
  }
}
