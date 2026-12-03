import { Buffer } from 'buffer/index.js';

const BASE64URL = 'base64url';

const isBase64Url = (encoding: unknown): boolean =>
  typeof encoding === 'string' && encoding.toLowerCase() === BASE64URL;

const base64UrlToBase64 = (value: string): string => value.replace(/-/g, '+').replace(/_/g, '/');

const base64ToBase64Url = (value: string): string =>
  value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

type ToString = (this: Buffer, encoding?: string, start?: number, end?: number) => string;

const originalFrom = Buffer.from.bind(Buffer);
const originalIsEncoding = Buffer.isEncoding.bind(Buffer);
const originalToString: ToString = Reflect.get(Buffer.prototype, 'toString');

Buffer.from = ((value: unknown, encodingOrOffset?: unknown, length?: unknown): Buffer => {
  if (typeof value === 'string' && isBase64Url(encodingOrOffset)) {
    return originalFrom(base64UrlToBase64(value), 'base64');
  }
  return Reflect.apply(originalFrom, Buffer, [value, encodingOrOffset, length]) as Buffer;
}) as typeof Buffer.from;

Buffer.isEncoding = (encoding: string): boolean =>
  isBase64Url(encoding) || originalIsEncoding(encoding);

Buffer.prototype.toString = function toString(
  this: Buffer,
  encoding?: string,
  start?: number,
  end?: number,
): string {
  if (isBase64Url(encoding)) {
    return base64ToBase64Url(originalToString.call(this, 'base64', start, end));
  }
  return originalToString.call(this, encoding, start, end);
};

Buffer.prototype.subarray = function subarray(this: Buffer, start?: number, end?: number): Buffer {
  const view = Uint8Array.prototype.subarray.call(this, start, end);
  return Object.setPrototypeOf(view, Buffer.prototype) as Buffer;
};

export const kMaxLength = 0x7fffffff;
export const constants = { MAX_LENGTH: kMaxLength };

export { Buffer };

export default { Buffer, constants, kMaxLength };
