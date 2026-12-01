import { Component, type RefObject } from 'react';

export interface KeepPlaceProps {
  readonly cursor: string | null;
  readonly scroller: RefObject<HTMLElement | null>;
}

interface Place {
  readonly row: Element;
  readonly top: number;
}

const placeIn = (scroller: HTMLElement | null): Place | null => {
  if (scroller === null || scroller.scrollTop <= 0) {
    return null;
  }
  const view = scroller.getBoundingClientRect();
  const visible = [...scroller.querySelectorAll('li')].filter((row) => {
    const { top, bottom } = row.getBoundingClientRect();
    return bottom > view.top && top < view.bottom;
  });
  const row = visible.find((item) => item.contains(document.activeElement)) ?? visible[0];
  return row === undefined ? null : { row, top: row.getBoundingClientRect().top };
};

export class KeepPlace extends Component<KeepPlaceProps> {
  override getSnapshotBeforeUpdate({ cursor }: KeepPlaceProps): Place | null {
    return cursor === this.props.cursor ? null : placeIn(this.props.scroller.current);
  }

  override componentDidUpdate(_props: KeepPlaceProps, _state: unknown, place: Place | null): void {
    const scroller = this.props.scroller.current;
    if (scroller === null || place?.row.isConnected !== true) {
      return;
    }
    const shift = place.row.getBoundingClientRect().top - place.top;
    if (shift === 0) {
      return;
    }
    scroller.scrollTop += shift;
  }

  override render() {
    return null;
  }
}
