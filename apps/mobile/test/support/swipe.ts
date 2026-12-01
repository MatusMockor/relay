import type { ThreadSummary } from '@relay/shared';
import { fireEvent } from '@testing-library/react';
import { expect, vi } from 'vitest';
import { rows, rowSubjects, subjectOf } from './mail-list';

export const ROW_WIDTH = 390;
export const START = { x: 200, y: 300 };

export interface Point {
  readonly x: number;
  readonly y: number;
}

const FINGER = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 };

let finger: Point = START;

const at = ({ x, y }: Point) => ({ clientX: x, clientY: y });

export const stubRowWidth = (): void => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(ROW_WIDTH);
};

export const rowOf = (thread: ThreadSummary | undefined): HTMLElement => {
  expect(thread).toBeDefined();
  const index = thread === undefined ? -1 : rowSubjects().indexOf(subjectOf(thread));
  const row = rows()[index];
  expect(row).toBeDefined();
  return row ?? document.body;
};

export const press = (row: HTMLElement, start: Point = START): void => {
  finger = start;
  fireEvent.pointerDown(row, { ...FINGER, ...at(start) });
};

export const moveBy = (row: HTMLElement, dx: number, dy = 0, { x, y }: Point = START): void => {
  finger = { x: x + dx, y: y + dy };
  fireEvent.pointerMove(row, { ...FINGER, ...at(finger) });
};

export const release = (row: HTMLElement): void => {
  fireEvent.pointerUp(row, { ...FINGER, ...at(finger) });
};

export const releaseBy = (row: HTMLElement, dx: number, dy = 0): void => {
  finger = { x: START.x + dx, y: START.y + dy };
  release(row);
};

export const pointerClick = (control: HTMLElement): void => {
  fireEvent.click(control, { detail: 1 });
};

export const cancel = (row: HTMLElement): void => {
  fireEvent.pointerCancel(row, FINGER);
};

export const secondFinger = (target: HTMLElement): void => {
  fireEvent.pointerDown(target, { ...FINGER, pointerId: 2, isPrimary: false, ...at(START) });
};

export const moveSecondFinger = (target: HTMLElement, dx: number): void => {
  const point = at({ x: START.x + dx, y: START.y });
  fireEvent.pointerMove(target, { ...FINGER, pointerId: 2, isPrimary: false, ...point });
};

export const liftSecondFinger = (target: HTMLElement, dx: number): void => {
  const point = at({ x: START.x + dx, y: START.y });
  fireEvent.pointerUp(target, { ...FINGER, pointerId: 2, isPrimary: false, ...point });
};

export const swipe = (row: HTMLElement, dx: number): void => {
  press(row);
  moveBy(row, dx / 2);
  moveBy(row, dx);
  release(row);
};

export const surfaceOf = (row: HTMLElement): HTMLElement => {
  const surface = row.parentElement;
  expect(surface).not.toBeNull();
  return surface ?? document.body;
};

export const rowAction = (label: string, row: HTMLElement): HTMLElement => {
  const button = surfaceOf(row).querySelector<HTMLElement>(
    `.m-row-action[aria-label^="${label}: "]`,
  );
  expect(button).toBeInstanceOf(HTMLButtonElement);
  return button ?? document.body;
};

export const swipeLook = (row: HTMLElement) => {
  const { dataset, style } = surfaceOf(row);
  return {
    x: style.getPropertyValue('--swipe-x'),
    side: dataset.swipe ?? null,
    armed: dataset.armed !== undefined,
  };
};

export const AT_REST = { x: '', side: null, armed: false };
