export const RELAY_WRITE_SEGMENT_BYTES = 65_536;

export const writeSegments = (bytes: Uint8Array, size: number): Uint8Array[] => {
  const segments: Uint8Array[] = [];
  for (let start = 0; start < bytes.byteLength; start += size) {
    segments.push(bytes.subarray(start, start + size));
  }
  return segments;
};
