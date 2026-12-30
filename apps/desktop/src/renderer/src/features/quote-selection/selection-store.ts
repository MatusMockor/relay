import { create } from 'zustand';
import { placeOf } from './selection-place';
import type { SourceSelection } from './source-selection';

interface SelectionState {
  readonly selected: SourceSelection | null;
}

export const useSelectionStore = create<SelectionState>(() => ({ selected: null }));

export const hideSelection = (): void => {
  if (useSelectionStore.getState().selected !== null) {
    useSelectionStore.setState({ selected: null });
  }
};

export const hideSelectionOf = (owner: Document): void => {
  if (useSelectionStore.getState().selected?.root.ownerDocument === owner) {
    hideSelection();
  }
};

export const publishSelection = (owner: Document, selected: SourceSelection | null): void => {
  if (selected === null) {
    hideSelectionOf(owner);
    return;
  }
  useSelectionStore.setState({ selected });
};

export const repositionSelection = (): void => {
  useSelectionStore.setState(({ selected }) =>
    selected === null
      ? {}
      : { selected: { ...selected, place: placeOf(selected.root, selected.range) } },
  );
};
