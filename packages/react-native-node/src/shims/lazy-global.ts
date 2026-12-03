type GlobalConstructorName = 'URL' | 'URLSearchParams';

const installed = (name: GlobalConstructorName): object => {
  const value: unknown = Reflect.get(globalThis, name);
  if (typeof value !== 'function') {
    throw new TypeError(`${name} is not installed on this runtime`);
  }
  return value;
};

const constructInstalled = (name: GlobalConstructorName, args: unknown[]): object => {
  const instance: unknown = Reflect.construct(installed(name) as new () => unknown, args);
  if (typeof instance !== 'object' || instance === null) {
    throw new TypeError(`${name} did not construct an object`);
  }
  return instance;
};

export const lazyGlobalConstructor = (name: GlobalConstructorName): object =>
  new Proxy(function lazyGlobal() {}, {
    construct: (_target, args: unknown[]) => constructInstalled(name, args),
    get: (_target, key): unknown => Reflect.get(installed(name), key),
    has: (_target, key) => Reflect.has(installed(name), key),
  });

export const currentGlobal = (name: GlobalConstructorName): unknown =>
  Reflect.get(globalThis, name);
