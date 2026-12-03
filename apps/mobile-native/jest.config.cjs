'use strict';

const path = require('node:path');

const SINGLETONS = ['react', 'react-native', '@tanstack/react-query'];

const TRANSFORMED_PACKAGES = [
  '\\.pnpm',
  '@relay',
  '@react-navigation',
  '(jest-)?react-native(-[^/]+)?',
  '@react-native(-community)?',
  'expo(-[^/]+)?',
  '@expo(-google-fonts)?',
];

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const packageDir = (name) => path.dirname(require.resolve(`${name}/package.json`));

const singletonMappings = {
  ...Object.fromEntries(SINGLETONS.map((name) => [`^${escapeRegex(name)}$`, packageDir(name)])),
  '^react/(.*)$': `${packageDir('react')}/$1`,
};

module.exports = {
  preset: 'jest-expo/ios',
  moduleNameMapper: singletonMappings,
  transformIgnorePatterns: [`node_modules/(?!(${TRANSFORMED_PACKAGES.join('|')})/)`],
};
