export const SMALLEST_DECODED_SHARE = 0.7;

export const mayFitWhenDecoded = (storedSize: number, maxBytes: number): boolean =>
  storedSize * SMALLEST_DECODED_SHARE <= maxBytes;
