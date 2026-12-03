import { hmac } from '@noble/hashes/hmac.js';
import { md5, sha1 } from '@noble/hashes/legacy.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { Buffer } from './buffer';

type BinaryInput = string | Uint8Array;

interface HashState {
  update(data: Uint8Array): unknown;
  digest(): Uint8Array;
}

const ALGORITHMS = { md5, sha1, sha256, sha512 };

const MAX_RANDOM_CHUNK = 65_536;

const algorithmOf = (name: string): (typeof ALGORITHMS)[keyof typeof ALGORITHMS] => {
  const key = name.toLowerCase().replace('-', '');
  if (!Object.hasOwn(ALGORITHMS, key)) {
    throw new Error(`Digest method not supported: ${name}`);
  }
  return ALGORITHMS[key as keyof typeof ALGORITHMS];
};

const toBytes = (data: BinaryInput, encoding?: string): Uint8Array =>
  typeof data === 'string' ? Buffer.from(data, encoding ?? 'utf8') : data;

class Hash {
  constructor(private readonly state: HashState) {}

  update(data: BinaryInput, encoding?: string): this {
    this.state.update(toBytes(data, encoding));
    return this;
  }

  digest(): Buffer;
  digest(encoding: string): string;
  digest(encoding?: string): Buffer | string {
    const bytes = Buffer.from(this.state.digest());
    if (encoding === undefined) {
      return bytes;
    }
    return bytes.toString(encoding);
  }
}

export const createHash = (name: string): Hash => new Hash(algorithmOf(name).create());

export const createHmac = (name: string, key: BinaryInput): Hash =>
  new Hash(hmac.create(algorithmOf(name), toBytes(key)));

type RandomTarget = Int8Array | Uint8Array | Int16Array | Uint16Array | Int32Array | Uint32Array;

export const getRandomValues = <View extends RandomTarget>(view: View): View =>
  globalThis.crypto.getRandomValues(view);

const randomFill = (bytes: Buffer): Buffer => {
  for (let offset = 0; offset < bytes.length; offset += MAX_RANDOM_CHUNK) {
    getRandomValues(bytes.subarray(offset, Math.min(bytes.length, offset + MAX_RANDOM_CHUNK)));
  }
  return bytes;
};

export function randomBytes(size: number): Buffer;
export function randomBytes(
  size: number,
  callback: (error: Error | null, bytes: Buffer) => void,
): undefined;
export function randomBytes(
  size: number,
  callback?: (error: Error | null, bytes: Buffer) => void,
): Buffer | undefined {
  const bytes = randomFill(Buffer.alloc(size));
  if (callback === undefined) {
    return bytes;
  }
  setTimeout(() => {
    callback(null, bytes);
  }, 0);
  return undefined;
}

export const randomUUID = (): string => {
  const bytes = randomFill(Buffer.alloc(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export const timingSafeEqual = (left: Uint8Array, right: Uint8Array): boolean => {
  if (left.byteLength !== right.byteLength) {
    throw new RangeError('Input buffers must have the same byte length');
  }
  let difference = 0;
  for (let index = 0; index < left.byteLength; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
};

export default {
  createHash,
  createHmac,
  getRandomValues,
  randomBytes,
  randomUUID,
  timingSafeEqual,
};
