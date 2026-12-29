import { LauncherSettings } from '../../launcher/settings/LauncherSettings';
import { SectionHeader } from '../SectionHeader';

export function AgentsSection() {
  return (
    <>
      <SectionHeader title="Agenti" />
      <LauncherSettings />
    </>
  );
}
