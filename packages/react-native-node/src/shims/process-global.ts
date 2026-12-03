import process from './process';

const existing: unknown = Reflect.get(globalThis, 'process');

if (existing === undefined) {
  Reflect.defineProperty(globalThis, 'process', {
    value: process,
    writable: true,
    configurable: true,
  });
}
