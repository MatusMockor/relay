import type { SyntheticEvent } from 'react';

const CONTROL = 'a[href], button, input, select, textarea, [role="button"]';

let latest: HTMLElement | null = null;

const rememberControl = ({ target }: SyntheticEvent): void => {
  latest = target instanceof Element ? target.closest<HTMLElement>(CONTROL) : null;
};

const rememberFocusedControl = ({ target }: SyntheticEvent): void => {
  if (!(target instanceof HTMLElement) || !target.matches(CONTROL)) {
    return;
  }
  latest = target;
};

export const pressedControlProps = {
  onPointerDownCapture: rememberControl,
  onClickCapture: rememberControl,
  onKeyDownCapture: rememberControl,
  onFocusCapture: rememberFocusedControl,
} as const;

export const currentControl = (): HTMLElement | null => latest;

export const forgetPressedControl = (): void => {
  latest = null;
};
