import { z } from 'zod';

const MAX_CHUNK_LENGTH = 16_777_216;
const BINARY_SLICE = 0x2000;
const ALPHABET_THEN_PADDING = /^[A-Za-z0-9+/]*={0,2}$/;

export const Base64ChunkSchema = z
  .string()
  .max(MAX_CHUNK_LENGTH)
  .refine(
    (chunk) => chunk.length % 4 === 0 && ALPHABET_THEN_PADDING.test(chunk),
    'Not a padded base64 chunk',
  );

const paddingOf = (chunk: string): number => {
  if (chunk.endsWith('==')) {
    return 2;
  }
  return chunk.endsWith('=') ? 1 : 0;
};

export const base64ByteLength = (chunk: string): number =>
  (chunk.length / 4) * 3 - paddingOf(chunk);

export const bytesOfBase64 = (chunk: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(chunk);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
};

export const base64OfBytes = (bytes: Uint8Array): string => {
  const parts: string[] = [];
  for (let start = 0; start < bytes.length; start += BINARY_SLICE) {
    parts.push(String.fromCharCode(...bytes.subarray(start, start + BINARY_SLICE)));
  }
  return btoa(parts.join(''));
};

export const decodedChunk = (chunk: string): Uint8Array<ArrayBuffer> | undefined => {
  try {
    return bytesOfBase64(chunk);
  } catch {
    return undefined;
  }
};
