import type { AgentSourceKind } from '@relay/shared/domain';
import type { AgentSource, AgentSourceReading } from './agent-source';
import { AgentSourceError } from './agent-source-error';

export class UnconfiguredAgentSource implements AgentSource {
  constructor(readonly kind: AgentSourceKind) {}

  read(): Promise<AgentSourceReading> {
    return Promise.reject(new AgentSourceError('notConfigured', 'Zdroj nie je nastavený.'));
  }
}
