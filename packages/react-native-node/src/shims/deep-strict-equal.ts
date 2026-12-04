type Pair = [unknown, unknown];

const ownKeys = (value: object): PropertyKey[] =>
  Reflect.ownKeys(value).filter((key) => Object.prototype.propertyIsEnumerable.call(value, key));

const sameBytes = (left: ArrayBufferView, right: ArrayBufferView): boolean => {
  const a = new Uint8Array(left.buffer, left.byteOffset, left.byteLength);
  const b = new Uint8Array(right.buffer, right.byteOffset, right.byteLength);
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
};

const sameEntries = (left: Map<unknown, unknown>, right: Map<unknown, unknown>): boolean =>
  left.size === right.size &&
  [...left].every(([key, value]) => right.has(key) && isDeepStrictEqual(value, right.get(key)));

const sameMembers = (left: Set<unknown>, right: Set<unknown>): boolean =>
  left.size === right.size && [...left].every((member) => right.has(member));

const sameKeys = ([left, right]: [object, object]): boolean => {
  const keys = ownKeys(left);
  return (
    keys.length === ownKeys(right).length &&
    keys.every(
      (key) =>
        Object.prototype.propertyIsEnumerable.call(right, key) &&
        isDeepStrictEqual(Reflect.get(left, key), Reflect.get(right, key)),
    )
  );
};

const sameSpecial = ([left, right]: [object, object]): boolean | undefined => {
  if (left instanceof Date) {
    return Object.is(left.getTime(), (right as Date).getTime());
  }
  if (left instanceof RegExp) {
    const other = right as RegExp;
    return (
      left.source === other.source &&
      left.flags === other.flags &&
      left.lastIndex === other.lastIndex
    );
  }
  if (ArrayBuffer.isView(left)) {
    return sameBytes(left, right as ArrayBufferView);
  }
  if (left instanceof Map) {
    return sameEntries(left, right as Map<unknown, unknown>);
  }
  if (left instanceof Set) {
    return sameMembers(left, right as Set<unknown>);
  }
  return undefined;
};

const bothObjects = ([left, right]: Pair): [object, object] | null => {
  if (typeof left !== 'object' || typeof right !== 'object' || left === null || right === null) {
    return null;
  }
  return [left, right];
};

export const isDeepStrictEqual = (left: unknown, right: unknown): boolean => {
  if (Object.is(left, right)) {
    return true;
  }
  const objects = bothObjects([left, right]);
  if (objects === null) {
    return false;
  }
  if (Object.getPrototypeOf(objects[0]) !== Object.getPrototypeOf(objects[1])) {
    return false;
  }
  return (sameSpecial(objects) ?? true) && sameKeys(objects);
};
