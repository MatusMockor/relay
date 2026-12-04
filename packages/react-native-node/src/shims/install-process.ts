import process from './process';

const defineMissing = (target: object, key: string, value: unknown): void => {
  if (Reflect.get(target, key) !== undefined) {
    return;
  }
  Reflect.defineProperty(target, key, { value, writable: true, configurable: true });
};

export const installProcess = (target: object): void => {
  const existing: unknown = Reflect.get(target, 'process');
  if (existing === undefined) {
    defineMissing(target, 'process', process);
    return;
  }
  if (typeof existing !== 'object' || existing === null) {
    return;
  }
  Object.entries(process).forEach(([key, value]) => {
    defineMissing(existing, key, value);
  });
};
