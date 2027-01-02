import { act, fireEvent } from '@testing-library/react';

export const hold = (element: Element): void => {
  act(() => {
    fireEvent.pointerDown(element);
    fireEvent.mouseDown(element, { detail: 1 });
  });
};

export const releaseOn = (element: Element): void => {
  act(() => {
    fireEvent.pointerUp(element);
    fireEvent.mouseUp(element, { detail: 1 });
    fireEvent.click(element, { detail: 1 });
  });
};
