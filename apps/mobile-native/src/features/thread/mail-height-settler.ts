import type { MailFrameCause } from './mail-frame-message';

export const MAX_RESIZE_CHANGES = 3;

export interface MailHeightReport {
  readonly value: number;
  readonly cause: MailFrameCause;
}

export interface MailHeightState {
  readonly height: number;
  readonly resizeChanges: number;
}

export const INITIAL_MAIL_HEIGHT_STATE: MailHeightState = { height: 80, resizeChanges: 0 };

export const settleMailHeight = (
  state: MailHeightState,
  { value, cause }: MailHeightReport,
): MailHeightState => {
  if (state.resizeChanges >= MAX_RESIZE_CHANGES || value === state.height) {
    return state;
  }
  if (cause === 'content') {
    return { ...state, height: value };
  }
  const resizeChanges = state.resizeChanges + 1;
  return value < state.height ? { height: value, resizeChanges } : { ...state, resizeChanges };
};
