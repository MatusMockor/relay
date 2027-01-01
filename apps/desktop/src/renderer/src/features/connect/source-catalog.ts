import type { SourceKey } from '@relay/shared';

export const SOURCE_DESCRIPTION: Readonly<Record<SourceKey, string>> = {
  slack:
    'Zmienky, priame správy a vlákna z viacerých pracovných priestorov. Len v lokálnom režime.',
  discord: 'Skratky na servery a kanály v oficiálnom webe Discordu.',
  t3: 'Sleduj vlákna, spusti nové alebo odovzdaj správu či e-mail agentovi.',
  hermes: 'Čítaj rozhovory, odpovedaj, povoľuj kroky a začni nový rozhovor.',
  paperclip: 'Sleduj úlohy, odpovedaj agentom, schvaľuj a zadaj novú úlohu.',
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
