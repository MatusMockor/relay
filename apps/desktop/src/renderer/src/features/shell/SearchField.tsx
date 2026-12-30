import { Icon } from '@relay/ui';
import { MOD } from '../../lib/platform-keys';
import { setUi } from '../../state/ui-store';
import { SearchInput } from './SearchInput';
import { SearchKey } from './SearchKey';

const openPalette = (): void => {
  setUi({ overlay: { kind: 'palette' } });
};

function SearchTrigger() {
  return (
    <button
      type="button"
      className="srch-row"
      aria-label="Hľadať všade"
      title={`Hľadať všade a prepnúť zdroj (${MOD}K)`}
      onClick={openPalette}
    >
      <Icon name="search" size={14} />
      <span className="srch-lb">Hľadať všade</span>
      <SearchKey label={`${MOD}K`} />
    </button>
  );
}

export function SearchField({ open }: { readonly open: boolean }) {
  return (
    <div className={open ? 'srch open' : 'srch'}>{open ? <SearchInput /> : <SearchTrigger />}</div>
  );
}
