import { useChatConnections, useShownChatEntries } from '@relay/client/react';
import type { ChatConnection } from '@relay/shared';
import { useState } from 'react';
import { isMailFolder } from '../../../state/folders';
import { useUiStore } from '../../../state/ui-store';
import type { SearchSources } from '../search-sources';
import { useSearchSources } from '../use-search-sources';
import {
  MAIL_PLACE,
  placeKey,
  type PlaceNames,
  placesFrom,
  type SearchPlace,
} from './search-place';

export interface SearchPlaceModel {
  readonly place: SearchPlace;
  readonly places: readonly SearchPlace[];
  readonly names: PlaceNames;
  readonly sources: SearchSources;
  readonly fromMail: boolean;
  readonly choose: (place: SearchPlace) => void;
}

const NO_CONNECTIONS: readonly ChatConnection[] = [];

export const useSearchPlace = (): SearchPlaceModel => {
  const [ui] = useState(() => useUiStore.getState());
  const [chosen, setChosen] = useState<string | null>(null);
  const connections = useChatConnections().data ?? NO_CONNECTIONS;
  const entries = useShownChatEntries();
  const names = { connections, entries };
  const sources = useSearchSources();
  const places = placesFrom(ui, names, sources);
  const place = places.find((item) => placeKey(item) === chosen) ?? places[0] ?? MAIL_PLACE;
  return {
    place,
    places,
    names,
    sources,
    fromMail: isMailFolder(ui.folder),
    choose: (next) => {
      setChosen(placeKey(next));
    },
  };
};
