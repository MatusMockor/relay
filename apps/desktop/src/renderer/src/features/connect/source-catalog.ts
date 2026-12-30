import type { SourceKey } from '@relay/shared';

export const SOURCE_DESCRIPTION: Readonly<Record<SourceKey, string>> = {
  slack:
    'Zmienky, priame správy a vlákna z viacerých pracovných priestorov. Len v lokálnom režime.',
  discord: 'Skratky na servery a kanály v oficiálnom webe Discordu.',
  t3: 'Sleduj vlákna a odovzdaj správu alebo e-mail agentovi.',
  hermes: 'Zisti, ktoré relácie čakajú na odpoveď alebo schválenie.',
  paperclip: 'Sleduj priebeh úloh, schválenia a zlyhania.',
  mail: 'Spoj viac účtov. Na úvodnej stránke uvidíš dôležité e-maily.',
};

export interface SourceGroup {
  readonly title: string;
  readonly sources: readonly SourceKey[];
}

export const SOURCE_GROUPS: readonly SourceGroup[] = [
  { title: 'Správy', sources: ['slack', 'discord'] },
  { title: 'Agenti', sources: ['t3', 'hermes', 'paperclip'] },
  { title: 'Pošta', sources: ['mail'] },
];
