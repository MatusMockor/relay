import type { MouseEvent, SyntheticEvent } from 'react';

const CONTROL = 'a[href], button, input, select, textarea, [role="button"]';

let latest: HTMLElement | null = null;
let pointer = false;

const rememberControl = ({ target }: SyntheticEvent): void => {
  latest = target instanceof Element ? target.closest<HTMLElement>(CONTROL) : null;
};

const rememberPointer = (event: SyntheticEvent): void => {
  pointer = true;
  rememberControl(event);
};

const rememberKey = (event: SyntheticEvent): void => {
  pointer = false;
  rememberControl(event);
};

const rememberClick = (event: MouseEvent): void => {
  pointer = event.detail > 0;
  rememberControl(event);
};

const rememberFocusedControl = ({ target }: SyntheticEvent): void => {
  if (!(target instanceof HTMLElement) || !target.matches(CONTROL)) {
    return;
  }
  latest = target;
};

export const pressedControlProps = {
  onPointerDownCapture: rememberPointer,
  onClickCapture: rememberClick,
  onKeyDownCapture: rememberKey,
  onFocusCapture: rememberFocusedControl,
} as const;

export const currentControl = (): HTMLElement | null => latest;

export const isUsingPointer = (): boolean => pointer;

export const forgetPressedControl = (): void => {
  latest = null;
  pointer = false;
};
