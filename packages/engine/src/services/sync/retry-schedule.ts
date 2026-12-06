export const RETRY_WARN_AFTER = 3;
export const RETRY_BACKOFF_CAP_PASSES = 64;
export const RETRY_CALENDAR_PASS_BYTES = 4_000_000;

const isPowerOfTwo = (value: number): boolean => (value & (value - 1)) === 0;

export const retryDue = (passes: number): boolean => {
  if (!Number.isInteger(passes) || passes < 1) {
    return false;
  }
  if (passes <= RETRY_WARN_AFTER) {
    return true;
  }
  if (passes <= RETRY_BACKOFF_CAP_PASSES) {
    return isPowerOfTwo(passes);
  }
  return passes % RETRY_BACKOFF_CAP_PASSES === 0;
};
