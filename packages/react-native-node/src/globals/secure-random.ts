export interface NativeRandom {
  (target: ArrayBuffer, byteOffset: number, byteLength: number): void;
}

export type WorkerLog = (level: string, line: string) => void;

export type RandomValues = <View extends ArrayBufferView>(view: View) => View;

const MAX_BYTES = 65_536;
const UNAVAILABLE = 'Secure random source is not available';

const OPTIONAL_INTEGER_ARRAYS = ['BigInt64Array', 'BigUint64Array'];

const optionalConstructor = (name: string): (new () => ArrayBufferView) | undefined => {
  const value: unknown = Reflect.get(globalThis, name);
  return typeof value === 'function' ? (value as new () => ArrayBufferView) : undefined;
};

const INTEGER_ARRAYS = [
  Int8Array,
  Uint8Array,
  Uint8ClampedArray,
  Int16Array,
  Uint16Array,
  Int32Array,
  Uint32Array,
  ...OPTIONAL_INTEGER_ARRAYS.map(optionalConstructor).filter(
    (ArrayType) => ArrayType !== undefined,
  ),
];

const namedError = (name: string, message: string): Error => {
  const error = new Error(message);
  error.name = name;
  return error;
};

const isIntegerArray = (view: unknown): view is ArrayBufferView =>
  INTEGER_ARRAYS.some((ArrayType) => view instanceof ArrayType);

const backingBuffer = (view: unknown): ArrayBuffer => {
  if (!isIntegerArray(view) || !(view.buffer instanceof ArrayBuffer)) {
    throw namedError('TypeMismatchError', 'The data argument must be an integer-type TypedArray');
  }
  if (view.byteLength > MAX_BYTES) {
    throw namedError(
      'QuotaExceededError',
      `The ArrayBufferView's byte length (${view.byteLength}) exceeds the number of bytes of entropy available via this API (${MAX_BYTES})`,
    );
  }
  return view.buffer;
};

const unavailable: RandomValues = () => {
  throw new Error(UNAVAILABLE);
};

export const secureRandomValues = (
  native: NativeRandom | undefined,
  log?: WorkerLog,
): RandomValues => {
  if (native === undefined) {
    log?.('error', UNAVAILABLE);
    return unavailable;
  }
  return (view) => {
    native(backingBuffer(view), view.byteOffset, view.byteLength);
    return view;
  };
};

const hexOf = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

export const createRandomUUID =
  (randomValues: RandomValues): (() => string) =>
  () => {
    const bytes = randomValues(new Uint8Array(16));
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
    const hex = hexOf(bytes);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
