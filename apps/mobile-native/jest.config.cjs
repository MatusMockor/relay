'use strict';

const TRANSFORMED_PACKAGES = [
  '\\.pnpm',
  '@relay',
  '@react-navigation',
  '(jest-)?react-native(-[^/]+)?',
  '@react-native(-community)?',
  'expo(-[^/]+)?',
  '@expo(-google-fonts)?',
];

module.exports = {
  preset: 'jest-expo/ios',
  resolver: require.resolve('./jest.resolver.cjs'),
  setupFiles: ['<rootDir>/test/support/resolve-expo-lazy-structured-clone.ts'],
  setupFilesAfterEnv: ['<rootDir>/test/support/jest-setup.ts'],
  moduleNameMapper: { '^vitest$': '<rootDir>/test/support/vitest-on-jest.cjs' },
  transformIgnorePatterns: [`node_modules/(?!(${TRANSFORMED_PACKAGES.join('|')})/)`],
};
