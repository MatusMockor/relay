export interface FlushDeadline {
  readonly reached: Promise<'expired'>;
  readonly passed: () => boolean;
  readonly expire: () => void;
  readonly cancel: () => void;
}

export const startDeadline = (fallbackMs: number | null, onPassed: () => void): FlushDeadline => {
  let passed = false;
  let expire = (): void => undefined;
  const reached = new Promise<'expired'>((resolve) => {
    expire = () => {
      passed = true;
      onPassed();
      resolve('expired');
    };
  });
  const timer = fallbackMs === null ? null : setTimeout(expire, fallbackMs);
  return {
    reached,
    passed: () => passed,
    expire,
    cancel: () => {
      if (timer === null) {
        return;
      }
      clearTimeout(timer);
    },
  };
};
