import type { AgentWorkRef } from '@relay/shared';
import { SOURCE_LABEL } from '../sources/source-names';

export interface AgentWorkViewProps {
  readonly work: AgentWorkRef;
}

export function AgentWorkView({ work }: AgentWorkViewProps) {
  return <div className="aw-view" role="region" aria-label={SOURCE_LABEL[work.source]} />;
}
