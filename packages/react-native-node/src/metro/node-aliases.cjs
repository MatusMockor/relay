'use strict';

const SHIMS = {
  buffer: 'buffer.ts',
  process: 'process.ts',
  crypto: 'crypto.ts',
  util: 'util.ts',
  url: 'url.ts',
  os: 'os.ts',
  dns: 'dns.ts',
  'dns/promises': 'dns-promises.ts',
  async_hooks: 'async-hooks.ts',
  assert: 'assert.ts',
  fs: 'empty.ts',
  child_process: 'empty.ts',
  http: 'empty.ts',
  https: 'empty.ts',
  worker_threads: 'empty.ts',
  diagnostics_channel: 'empty.ts',
};

const PACKAGES = {
  stream: 'readable-stream',
  events: 'events',
  path: 'path-browserify',
  zlib: 'browserify-zlib',
  string_decoder: 'string_decoder',
  punycode: 'punycode',
};

const SOCKET_SHIMS = {
  net: 'net-shim.ts',
  tls: 'tls-shim.ts',
};

const NON_BUILTIN_SHIMS = {
  'better-sqlite3': 'empty.ts',
};

const parentOf = (location) => location.replace(/[\\/][^\\/]*$/, '');

const packageRoot = (name) => parentOf(require.resolve(`${name}/package.json`));

const withNodePrefix = (aliases) =>
  Object.fromEntries(
    Object.entries(aliases).flatMap(([name, target]) => [
      [name, target],
      [`node:${name}`, target],
    ]),
  );

const mapValues = (record, toTarget) =>
  Object.fromEntries(Object.entries(record).map(([name, value]) => [name, toTarget(value)]));

const SOCKETS_ROOT = `${parentOf(__dirname)}/sockets`;

const nodeAliases = (shimRoot = `${parentOf(__dirname)}/shims`) => {
  const root = shimRoot.replace(/[\\/]+$/, '');
  const shim = (file) => `${root}/${file}`;
  return {
    ...withNodePrefix(mapValues(SHIMS, shim)),
    ...withNodePrefix(mapValues(SOCKET_SHIMS, (file) => `${SOCKETS_ROOT}/${file}`)),
    ...withNodePrefix(mapValues(PACKAGES, packageRoot)),
    ...mapValues(NON_BUILTIN_SHIMS, shim),
  };
};

module.exports = { nodeAliases };
