'use strict';

const path = require('node:path');

const LINKEDOM_WORKER = path.join(
  path.dirname(
    require.resolve('linkedom/package.json', {
      paths: [path.resolve(__dirname, '../../packages/client')],
    }),
  ),
  'worker.js',
);

const TRANSFORMED_PACKAGES = [
  '\\.pnpm',
  '@relay',
  '@react-navigation',
  '(jest-)?react-native(-[^/]+)?',
  '@react-native(-community)?',
  'expo(-[^/]+)?',
  '@expo(-google-fonts)?',
  '@shopify',
  'linkedom',
];

module.exports = {
  preset: 'jest-expo/ios',
  resolver: require.resolve('./jest.resolver.cjs'),
  setupFiles: ['<rootDir>/test/support/resolve-expo-lazy-structured-clone.ts'],
  setupFilesAfterEnv: ['<rootDir>/test/support/jest-setup.ts'],
  moduleNameMapper: {
    '^vitest$': '<rootDir>/test/support/vitest-on-jest.cjs',
    '^linkedom/worker$': LINKEDOM_WORKER,
  },
  transformIgnorePatterns: [`node_modules/(?!(${TRANSFORMED_PACKAGES.join('|')})/)`],
};
