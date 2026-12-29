import { placeKey, placeLabel, type SearchPlace } from './search-place';
import type { SearchPlaceModel } from './use-search-place';

export interface SearchPlacesProps {
  readonly model: SearchPlaceModel;
  readonly onChoose: (place: SearchPlace) => void;
}

export function SearchPlaces({ model, onChoose }: SearchPlacesProps) {
  const { place, places, names } = model;
  if (places.length < 2) {
    return null;
  }
  return (
    <div className="spal-chips" role="group" aria-label="Kde hľadať">
      {places.map((item) => {
        const on = item === place;
        return (
          <button
            key={placeKey(item)}
            type="button"
            className={on ? 'spal-chip on' : 'spal-chip'}
            aria-pressed={on}
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => {
              onChoose(item);
            }}
          >
            {placeLabel(item, names)}
          </button>
        );
      })}
    </div>
  );
}
