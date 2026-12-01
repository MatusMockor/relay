import { Icon, IconButton } from '@relay/ui';
import { setUi, useUiStore } from '../../state/ui-store';

export function ComposeSizeToggle() {
  const expanded = useUiStore((state) => state.composeExpanded);
  return (
    <IconButton
      label={expanded ? 'Zmenšiť okno' : 'Zväčšiť na celé okno'}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={() => {
        setUi({ composeExpanded: !expanded });
      }}
    >
      <Icon name={expanded ? 'shrink' : 'expand'} />
    </IconButton>
  );
}
