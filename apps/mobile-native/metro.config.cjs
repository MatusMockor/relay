'use strict';

const { statSync } = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { getBundleModeMetroConfig } = require('react-native-worklets/bundleMode');
const { nodeAliases } = require('@relay/react-native-node/metro');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');
const appOrigin = path.join(projectRoot, 'index.ts');

const NODE_PREFIX = 'node:';
const SINGLETONS = new Set(['react', 'react-native', '@tanstack/react-query', 'zustand']);

const aliases = new Map(
  Object.entries(nodeAliases()).map(([name, target]) => [
    name,
    { target, isFile: statSync(target).isFile() },
  ]),
);

const packageNameOf = (moduleName) => {
  const segments = moduleName.split('/');
  const length = moduleName.startsWith('@') ? 2 : 1;
  return segments.slice(0, length).join('/');
};

const withoutNodePrefix = (moduleName) =>
  moduleName.startsWith(NODE_PREFIX) ? moduleName.slice(NODE_PREFIX.length) : moduleName;

const resolveRequest = (context, moduleName, platform) => {
  const name = withoutNodePrefix(moduleName);
  const alias = aliases.get(name);
  if (alias !== undefined && alias.isFile) {
    return { type: 'sourceFile', filePath: alias.target };
  }
  if (alias !== undefined) {
    return context.resolveRequest(context, alias.target, platform);
  }
  if (SINGLETONS.has(packageNameOf(name))) {
    return context.resolveRequest({ ...context, originModulePath: appOrigin }, name, platform);
  }
  return context.resolveRequest(context, name, platform);
};

const config = getDefaultConfig(projectRoot);
config.watchFolders = [workspaceRoot];
config.resolver.resolveRequest = resolveRequest;

module.exports = getBundleModeMetroConfig(config);
