import { visibleAgentSources } from '@relay/shared';
import { useSourceVisibility } from '../../data/hooks/use-source-visibility';
import { AGENTS, agentsFolder } from '../../state/folders';
import { SOURCE_LABEL } from '../sources/source-names';
import { AGENTS_LABEL } from '../sources/use-source-title';
import { SidebarSection } from './SidebarSection';
import { SourceFolder } from './SourceFolder';

export function AgentsFolder() {
  const sources = visibleAgentSources(useSourceVisibility());
  if (sources.length === 0) {
    return null;
  }
  return (
    <SidebarSection Heading="h5" title={AGENTS_LABEL} collapseKey="sec:agents">
      <SourceFolder folder={AGENTS} icon="robot" label="Prehľad agentov" />
      {sources.map((source) => (
        <SourceFolder
          key={source}
          folder={agentsFolder(source)}
          icon="robot"
          label={SOURCE_LABEL[source]}
        />
      ))}
    </SidebarSection>
  );
}
