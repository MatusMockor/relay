const CONFIRM_AFTER_MS = 1_000;

export interface RepeatedClose {
  readonly isDeliberate: () => boolean;
  readonly refused: () => void;
}

export const createRepeatedClose = (): RepeatedClose => {
  let refusedAt = Number.NEGATIVE_INFINITY;
  return {
    isDeliberate: () => Date.now() - refusedAt >= CONFIRM_AFTER_MS,
    refused: () => {
      refusedAt = Date.now();
    },
  };
};
