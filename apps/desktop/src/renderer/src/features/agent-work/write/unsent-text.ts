const SAYS_UNSENT = /neodosl/i;

export const unsentText = (title: string, reason: string): string =>
  SAYS_UNSENT.test(reason) ? reason : `${title}: ${reason}`;
