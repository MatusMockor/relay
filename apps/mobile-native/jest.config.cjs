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
  setupFilesAfterEnv: ['<rootDir>/test/support/jest-setup.ts'],
  moduleNameMapper: { '^vitest$': '<rootDir>/test/support/vitest-on-jest.cjs' },
  transformIgnorePatterns: [`node_modules/(?!(${TRANSFORMED_PACKAGES.join('|')})/)`],
};
