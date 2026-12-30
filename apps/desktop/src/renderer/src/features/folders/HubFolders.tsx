import { NEXT, SOURCES } from '../../state/folders';
import { useNextCount } from '../next/use-next';
import { NEXT_LABEL } from '../sources/use-source-title';
import { SourceFolder } from './SourceFolder';

export function NextFolder() {
  return <SourceFolder folder={NEXT} icon="layers" label={NEXT_LABEL} count={useNextCount()} />;
}

export function SourcesFolder() {
  return <SourceFolder folder={SOURCES} icon="gear" label="Spravovať zdroje" />;
}
