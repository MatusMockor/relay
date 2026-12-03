type GlobalConstructorName = 'URL' | 'URLSearchParams';

type NewTarget = Parameters<typeof Reflect.construct>[2];

export const currentGlobal = (name: GlobalConstructorName): unknown =>
  Reflect.get(globalThis, name);

const installedOrNull = (name: GlobalConstructorName): (new () => unknown) | null => {
  const value = currentGlobal(name);
  return typeof value === 'function' ? (value as new () => unknown) : null;
};

const constructInstalled = (
  name: GlobalConstructorName,
  args: unknown[],
  newTarget: NewTarget,
): object => {
  const constructor = installedOrNull(name);
  if (constructor === null) {
    throw new TypeError(`${name} is not installed on this runtime`);
  }
  const instance: unknown = Reflect.construct(constructor, args, newTarget ?? constructor);
  if (typeof instance !== 'object' || instance === null) {
    throw new TypeError(`${name} did not construct an object`);
  }
  return instance;
};

export const lazyGlobalConstructor = (name: GlobalConstructorName): object => {
  const placeholder = function lazyGlobal() {};
  const proxy: object = new Proxy(placeholder, {
    apply: () => {
      throw new TypeError(`Failed to construct '${name}': Please use the 'new' operator`);
    },
    construct: (_target, args: unknown[], newTarget) =>
      constructInstalled(name, args, newTarget === proxy ? undefined : newTarget),
    get: (target, key): unknown => Reflect.get(installedOrNull(name) ?? target, key),
    has: (target, key) => Reflect.has(installedOrNull(name) ?? target, key),
  });
  return proxy;
};
