import type { AgentOverviewClient } from '../../agents/agent-overview-client';

export interface ConfigFormProps<Config> {
  readonly client: AgentOverviewClient;
  readonly config: Config | null;
  readonly focusFirst: boolean;
  readonly onSaved: () => void;
  readonly onCancel?: () => void;
}
