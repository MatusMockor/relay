import { relayConfig } from '@relay/config/eslint';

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
];
