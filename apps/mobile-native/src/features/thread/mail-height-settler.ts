export type MailHeightSettler = (frameWidth: number, measured: number) => number;

interface SettlerState {
  width: number;
  current: number;
  growth: number;
  stopped: boolean;
}

const freshState = (width: number): SettlerState => ({
  width,
  current: Number.NaN,
  growth: 0,
  stopped: false,
});

export const createMailHeightSettler = (): MailHeightSettler => {
  let state = freshState(Number.NaN);
  return (frameWidth, measured) => {
    if (frameWidth !== state.width) {
      state = freshState(frameWidth);
    }
    const growth = measured - state.current;
    if (growth > 0 && (state.stopped || growth === state.growth)) {
      state.stopped = true;
      return state.current;
    }
    state.growth = growth > 0 ? growth : 0;
    state.current = measured;
    return measured;
  };
};
