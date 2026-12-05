import type { MailFrameCause } from './mail-frame-message';

export const MAX_RESIZE_CHANGES = 3;
export const MAX_REVERSALS = 3;

export type MailHeightDirection = 'none' | 'grow' | 'shrink';

export interface MailHeightReport {
  readonly value: number;
  readonly cause: MailFrameCause;
}

export interface MailHeightState {
  readonly height: number;
  readonly resizeChanges: number;
  readonly reversals: number;
  readonly direction: MailHeightDirection;
}

export const INITIAL_MAIL_HEIGHT_STATE: MailHeightState = {
  height: 80,
  resizeChanges: 0,
  reversals: 0,
  direction: 'none',
};

export const restartMailHeight = (height: number): MailHeightState => ({
  ...INITIAL_MAIL_HEIGHT_STATE,
  height,
});

const isFrozen = (state: MailHeightState): boolean => state.reversals >= MAX_REVERSALS;

const ignoresResize = (state: MailHeightState): boolean =>
  state.resizeChanges >= MAX_RESIZE_CHANGES;

const applied = (state: MailHeightState, value: number): MailHeightState => {
  const direction = value > state.height ? 'grow' : 'shrink';
  const reversed = state.direction !== 'none' && state.direction !== direction;
  const reversals = reversed ? state.reversals + 1 : state.reversals;
  const height = reversals >= MAX_REVERSALS ? Math.max(state.height, value) : value;
  return { ...state, height, direction, reversals };
};

export const settleMailHeight = (
  state: MailHeightState,
  { value, cause }: MailHeightReport,
): MailHeightState => {
  if (isFrozen(state) || value === state.height) {
    return state;
  }
  if (cause === 'content') {
    return applied(state, value);
  }
  if (ignoresResize(state)) {
    return state;
  }
  const counted = { ...state, resizeChanges: state.resizeChanges + 1 };
  return value < state.height ? applied(counted, value) : counted;
};
