import type { SourceKey } from '@relay/shared';
import { useSourceVisibility } from '../../../data/hooks/use-source-visibility';
import { DiscordLaunchSettings } from '../../discord-launch/DiscordLaunchSettings';
import { useDiscordLaunchClient } from '../../discord-launch/use-discord-launch';
import { SectionHeader } from '../SectionHeader';
import { SourceOff } from '../SourceOff';

const TITLE = 'Spúšťanie z Discordu';
const NEEDED: readonly SourceKey[] = ['discord', 't3'];

export function DiscordLaunchSection() {
  const client = useDiscordLaunchClient();
  const { hiddenSources } = useSourceVisibility();
  const hidden = NEEDED.filter((source) => hiddenSources.includes(source));
  if (client === null) {
    return (
      <SectionHeader title={TITLE}>
        Spúšťanie z Discordu funguje len v aplikácii Relay pre počítač.
      </SectionHeader>
    );
  }
  if (hidden.length > 0) {
    return <SourceOff title={TITLE} sources={hidden} />;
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
