import type { AiModelCatalogEntries } from '@relay/shared';
import { RUNNER_LABELS } from './model-labels';

const REFRESHED = 'Zoznam modelov je obnovený.';
const NOTHING_FOUND = 'Zoznam modelov sa nepodarilo načítať. Skontroluj, či je nástroj prihlásený.';

export const refreshNote = (
  previous: AiModelCatalogEntries,
  next: AiModelCatalogEntries,
): string => {
  const listed = next.filter((entry) => entry.models.length > 0);
  if (listed.length === 0) {
    return NOTHING_FOUND;
  }
  const unchanged = listed.filter((entry) =>
    previous.some(
      (known) => known.runner === entry.runner && known.refreshedAt === entry.refreshedAt,
    ),
  );
  if (unchanged.length === 0) {
    return REFRESHED;
  }
  const names = unchanged.map((entry) => RUNNER_LABELS[entry.runner]).join(' a ');
  return `Zoznam pre ${names} sa nepodarilo obnoviť, ostáva posledný známy.`;
};
