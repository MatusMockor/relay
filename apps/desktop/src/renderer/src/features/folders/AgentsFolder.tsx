import { useDeviceFeatures } from '../../data/hooks/use-device-features';
import { AGENTS } from '../../state/folders';
import { AGENTS_LABEL } from '../sources/use-source-title';
import { SidebarSection } from './SidebarSection';
import { SourceFolder } from './SourceFolder';

export function AgentsFolder() {
  const { agentOverview } = useDeviceFeatures();
  if (!agentOverview) {
    return null;
  }
  return (
    <SidebarSection Heading="h5" title={AGENTS_LABEL} collapseKey="sec:agents">
      <SourceFolder folder={AGENTS} icon="robot" label="Prehľad agentov" />
    </SidebarSection>
  );
}
