import type { Picker } from './use-picker';

const LOADING = 'Načítavam…';
const LOAD_FAILED = 'Zoznam sa nepodarilo načítať';
const UNAVAILABLE = 'Nedostupné';

export const emptyText = (
  { catalog, loading }: Picker,
  field: 'projects' | 'agents' | 'actions',
  text: string,
): string => {
  if (catalog === null) {
    return loading ? LOADING : UNAVAILABLE;
  }
  return catalog[field] === null ? LOAD_FAILED : text;
};

export const machinesEmptyText = ({ loading, failure, error }: Picker): string => {
  if (loading) {
    return LOADING;
  }
  return failure === null && error === null ? 'Žiadny stroj nie je dostupný' : UNAVAILABLE;
};
