import { Icon } from '@relay/ui';
import { PaletteOption } from '../PaletteOption';
import { placeLabel, type PlaceNames, type SearchPlace } from './search-place';

export interface WidenOptionProps {
  readonly id: string;
  readonly place: SearchPlace;
  readonly names: PlaceNames;
  readonly active: boolean;
  readonly onHover: () => void;
  readonly onPick: () => void;
}

const widenLabel = (place: SearchPlace, names: PlaceNames): string =>
  place.kind === 'everything'
    ? 'Hľadať v pošte aj v Slacku'
    : `Hľadať v celom workspace ${placeLabel(place, names)}`;

export function WidenOption({ id, place, names, active, onHover, onPick }: WidenOptionProps) {
  return (
    <PaletteOption
      id={id}
      active={active}
      className="spal-cmd spal-widen"
      onHover={onHover}
      onPick={onPick}
    >
      <Icon name="search" size={14} />
      {widenLabel(place, names)}
    </PaletteOption>
  );
}
