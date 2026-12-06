const DECODED_SHARES: ReadonlyMap<string, number> = new Map([
  ['base64', 0.7],
  ['quoted-printable', 0.3],
  ['7bit', 1],
  ['8bit', 1],
  ['binary', 1],
]);

export const SMALLEST_DECODED_SHARE = 0.3;

export const smallestDecodedShareOf = (encoding: string | null): number =>
  DECODED_SHARES.get(encoding?.trim().toLowerCase() ?? '') ?? SMALLEST_DECODED_SHARE;

export const mayFitWhenDecoded = (
  storedSize: number,
  maxBytes: number,
  encoding: string | null = null,
): boolean => storedSize * smallestDecodedShareOf(encoding) <= maxBytes;
