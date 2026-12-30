export type Claim = (run: () => void) => void;

export type KeyStep = (event: KeyboardEvent, claim: Claim) => boolean;

export const claimWith =
  (event: KeyboardEvent): Claim =>
  (run) => {
    event.preventDefault();
    run();
  };

export const digitOf = (event: KeyboardEvent): number | null =>
  /^Digit[0-9]$/.test(event.code) ? Number(event.code.slice(5)) : null;
