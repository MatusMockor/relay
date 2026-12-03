import { Buffer } from '../shims/buffer';

const ASCII_WHITESPACE = /[\t\n\f\r ]/g;
const BASE64_ALPHABET = /^[A-Za-z0-9+/]*$/;
const ABOVE_LATIN1 = /[Ā-￿]/;

const invalidCharacter = (message: string): Error => {
  const error = new Error(message);
  error.name = 'InvalidCharacterError';
  return error;
};

export const btoa = (data: unknown): string => {
  const text = String(data);
  if (ABOVE_LATIN1.test(text)) {
    throw invalidCharacter('Invalid character');
  }
  return Buffer.from(text, 'latin1').toString('base64');
};

export const atob = (data: unknown): string => {
  const text = String(data).replace(ASCII_WHITESPACE, '');
  const unpadded = text.length % 4 === 0 ? text.replace(/={1,2}$/, '') : text;
  if (!BASE64_ALPHABET.test(unpadded) || unpadded.length % 4 === 1) {
    throw invalidCharacter('The string to be decoded is not correctly encoded.');
  }
  return Buffer.from(unpadded, 'base64').toString('latin1');
};
