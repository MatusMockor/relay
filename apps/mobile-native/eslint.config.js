import { relayConfig } from '@relay/config/eslint';

const TEST_ONLY_MESSAGE =
  'Test support and fixtures (certificates, fake sockets) must never reach the app bundle.';

export default [
  ...relayConfig({
    tsconfigRootDir: import.meta.dirname,
    boundary: 'app',
    react: true,
    ignores: ['ios/**', 'android/**', '.expo/**'],
  }),
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    files: ['e2e/scripts/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: {
        http: 'readonly',
        json: 'readonly',
        output: 'writable',
        WEB: 'readonly',
        PREFIX: 'readonly',
        MS: 'readonly',
        GOOGLE_STUB: 'readonly',
        TOKEN: 'readonly',
        REFRESH: 'readonly',
        REFRESHES: 'readonly',
      },
    },
  },
  {
    files: ['src/session/core-transports.ts'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    files: ['index.ts', 'src/**/*.{ts,tsx}', 'modules/**/*.ts'],
    ignores: ['src/**/__tests__/**', 'src/**/*.test.{ts,tsx}', 'modules/**/__tests__/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@relay/react-native-node/testing',
                '@relay/store-sqlite/testing',
                '@relay/local-runtime/testing',
                '**/fixtures/**',
                '**/test/support/**',
              ],
              message: TEST_ONLY_MESSAGE,
            },
          ],
        },
      ],
    },
  },
];
