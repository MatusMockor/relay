import { useChatEnabled } from '@relay/client/react';
import { Icon } from '@relay/ui';
import { MOD } from '../../lib/platform-keys';
import { openSearchPalette } from '../search/search-actions';
import { SearchInput } from './SearchInput';
import { SearchKey } from './SearchKey';

function SearchTrigger() {
  const target = useChatEnabled() ? 'v pošte a v Slacku' : 'v pošte';
  return (
    <button
      type="button"
      className="srch-row"
      title={`Hľadať ${target} (${MOD}F)`}
      onClick={openSearchPalette}
    >
      <Icon name="search" size={14} />
      <span className="srch-lb">Hľadať</span>
      <SearchKey label="/" />
    </button>
  );
}

export function SearchField({ open }: { readonly open: boolean }) {
  return (
    <div className={open ? 'srch open' : 'srch'}>{open ? <SearchInput /> : <SearchTrigger />}</div>
  );
}
