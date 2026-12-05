import { DOMParser } from 'linkedom/worker';

export const installMailDom = (target: object = globalThis): void => {
  if (Reflect.get(target, 'DOMParser') !== undefined) {
    return;
  }
  Reflect.set(target, 'DOMParser', DOMParser);
};
