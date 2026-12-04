import { syncBuiltinESMExports } from 'node:module';
import nodeNet from 'node:net';
import nodeTls from 'node:tls';
import * as netShim from '../../src/sockets/net-shim';
import * as tlsShim from '../../src/sockets/tls-shim';

const replaceNamedExport = (target: object, key: string, value: unknown): (() => void) => {
  const original: unknown = Reflect.get(target, key);
  Reflect.set(target, key, value);
  syncBuiltinESMExports();
  Reflect.set(target, key, original);
  return () => {
    syncBuiltinESMExports();
  };
};

export const routeNodeSocketsToShims = (): (() => void) => {
  const restoreNet = replaceNamedExport(nodeNet, 'connect', netShim.connect);
  const originalTlsConnect: unknown = Reflect.get(nodeTls, 'connect');
  Reflect.set(nodeTls, 'connect', tlsShim.connect);
  return () => {
    Reflect.set(nodeTls, 'connect', originalTlsConnect);
    restoreNet();
  };
};

export const routeCommonJsSocketsToShims = (): (() => void) => {
  const originalNetConnect: unknown = Reflect.get(nodeNet, 'connect');
  const originalTlsConnect: unknown = Reflect.get(nodeTls, 'connect');
  Reflect.set(nodeNet, 'connect', netShim.connect);
  Reflect.set(nodeTls, 'connect', tlsShim.connect);
  return () => {
    Reflect.set(nodeNet, 'connect', originalNetConnect);
    Reflect.set(nodeTls, 'connect', originalTlsConnect);
  };
};
