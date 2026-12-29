import { useDeviceFeatures } from '../../../data/hooks/use-device-features';
import { SectionHeader } from '../SectionHeader';
import { SourceOff } from '../SourceOff';

export function AgentsSection() {
  const { agentOverview, launcher } = useDeviceFeatures();
  if (!agentOverview && !launcher) {
    return <SourceOff title="Agenti" />;
  }
  return (
    <SectionHeader title="Agenti">
      Prehľad agentov a ich spúšťanie z mailov a zo správ v Slacku.
    </SectionHeader>
  );
}
