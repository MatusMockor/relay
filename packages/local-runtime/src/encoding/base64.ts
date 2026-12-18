const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const PAD = 61;
const CHUNK = 0x2000;

const ENCODE = Uint8Array.from(ALPHABET, (char) => char.charCodeAt(0));

const DECODE = (() => {
  const table = new Int16Array(128).fill(-1);
  ENCODE.forEach((code, index) => {
    table[code] = index;
  });
  return table;
})();

const charsToString = (chars: Uint8Array): string => {
  const parts: string[] = [];
  for (let start = 0; start < chars.length; start += CHUNK) {
    parts.push(String.fromCharCode(...chars.subarray(start, start + CHUNK)));
  }
  return parts.join('');
};

const sextet = (value: number, shift: number): number => ENCODE[(value >> shift) & 63] ?? PAD;

export const encodeBase64 = (bytes: Uint8Array): string => {
  if (typeof Buffer === 'function') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  const chars = new Uint8Array(Math.ceil(bytes.length / 3) * 4).fill(PAD);
  for (let index = 0, out = 0; index < bytes.length; index += 3, out += 4) {
    const remaining = bytes.length - index;
    const value =
      ((bytes[index] ?? 0) << 16) | ((bytes[index + 1] ?? 0) << 8) | (bytes[index + 2] ?? 0);
    chars[out] = sextet(value, 18);
    chars[out + 1] = sextet(value, 12);
    chars[out + 2] = remaining > 1 ? sextet(value, 6) : PAD;
    chars[out + 3] = remaining > 2 ? sextet(value, 0) : PAD;
  }
  return charsToString(chars);
};

const sextetAt = (value: string, index: number): number => {
  const decoded = DECODE[value.charCodeAt(index)] ?? -1;
  if (decoded < 0) {
    throw new Error(`Invalid base64 character at ${String(index)}`);
  }
  return decoded;
};

export const decodeBase64 = (value: string): Uint8Array => {
  const data = value.replace(/=+$/, '');
  if (data.length % 4 === 1) {
    throw new Error('Invalid base64 length');
  }
  const bytes = new Uint8Array(Math.floor((data.length * 3) / 4));
  for (let index = 0, out = 0; index < data.length; index += 4, out += 3) {
    const value =
      (sextetAt(data, index) << 18) |
      (sextetAt(data, index + 1) << 12) |
      (index + 2 < data.length ? sextetAt(data, index + 2) << 6 : 0) |
      (index + 3 < data.length ? sextetAt(data, index + 3) : 0);
    bytes[out] = (value >> 16) & 255;
    if (out + 1 < bytes.length) {
      bytes[out + 1] = (value >> 8) & 255;
    }
    if (out + 2 < bytes.length) {
      bytes[out + 2] = value & 255;
    }
  }
  return bytes;
};
