const CID_PREFIX = /^cid:/i;
const ANGLE_BRACKETS = /^<|>$/g;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const WHITESPACE = /\s+/g;

const decoded = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export const cidKey = (value: string): string =>
  decoded(value.trim().replace(CID_PREFIX, '')).trim().replace(ANGLE_BRACKETS, '').toLowerCase();

export const compactBase64 = (value: string): string => value.replace(WHITESPACE, '');

export const isBase64 = (value: string): boolean => value.length % 4 === 0 && BASE64.test(value);

export const decodedSize = (base64: string): number => {
  const padding = base64.endsWith('==') ? 2 : Number(base64.endsWith('='));
  return (base64.length / 4) * 3 - padding;
};
