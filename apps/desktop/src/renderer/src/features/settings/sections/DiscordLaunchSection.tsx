import { useLauncherVisible } from '../../../data/hooks/use-source-visibility';
import { DiscordLaunchSettings } from '../../discord-launch/DiscordLaunchSettings';
import { useDiscordLaunchClient } from '../../discord-launch/use-discord-launch';
import { SectionHeader } from '../SectionHeader';
import { SourceOff } from '../SourceOff';

const TITLE = 'Spúšťanie z Discordu';

export function DiscordLaunchSection() {
  const client = useDiscordLaunchClient();
  const launcher = useLauncherVisible();
  if (client === null) {
    return (
      <SectionHeader title={TITLE}>
        Spúšťanie z Discordu funguje len v aplikácii Relay pre počítač.
      </SectionHeader>
    );
  }
  if (!launcher) {
    return <SourceOff title={TITLE} sources={['t3']} />;
  }
  return (
    <>
      <SectionHeader title={TITLE}>
        Pravým klikom na správu v Discorde spustíš vlákno v T3 Code. Funguje to, iba kým je Relay
        zapnutý. Keď ho zavrieš alebo počítač spí, príkazy v Discorde neodpovedajú.
      </SectionHeader>
      <DiscordLaunchSettings client={client} />
    </>
  );
}
