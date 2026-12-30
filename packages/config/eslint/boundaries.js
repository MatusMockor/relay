import { builtinModules } from 'node:module';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const bareBuiltinNames = [
  ...new Set(
    builtinModules.filter((name) => !name.startsWith('node:')).map((name) => name.split('/')[0]),
  ),
];

const bareBuiltinRegex = `^(${bareBuiltinNames.map(escapeRegex).join('|')})(/|$)`;

const appsRestriction = {
  regex: '^@relay/(desktop|server|mobile-native|agent-bridge)(/|$)|(^|/)apps/',
  message: 'Packages must never import from apps.',
};

const portableRestrictions = [
  { regex: '^node:', message: 'Portable packages must not import Node built-ins.' },
  { regex: bareBuiltinRegex, message: 'Portable packages must not import Node built-ins.' },
  { regex: '^electron', message: 'Portable packages must not import Electron.' },
  { regex: '^better-sqlite3', message: 'Portable packages must not import better-sqlite3.' },
  {
    regex: '^(react-native|expo)(-[^/]*)?(/|$)|^@expo/',
    message: 'Portable packages must not import React Native or Expo.',
  },
  {
    regex:
      '^@relay/(ai|mcp-mail|task-systems|calendar|agent-launch|slack-core|agent-overview|discord-bridge)(/|$)',
    message: 'Portable packages must not import Node-only workspace packages.',
  },
];

const boundaryRules = {
  shared: [
    {
      regex: '^(?!zod(/|$)|\\.)',
      message: '@relay/shared may import only zod.',
    },
  ],
  engine: [
    {
      regex: '^(?!@relay/shared(/|$)|\\.)',
      message: '@relay/engine may import only @relay/shared.',
    },
  ],
  package: [appsRestriction],
  portable: [appsRestriction, ...portableRestrictions],
  app: [],
};

export const boundaryKinds = Object.keys(boundaryRules);

export function boundaryConfig(kind) {
  const patterns = boundaryRules[kind];
  if (patterns === undefined) {
    throw new Error(`Unknown boundary kind "${kind}". Use one of: ${boundaryKinds.join(', ')}.`);
  }
  if (patterns.length === 0) {
    return [];
  }
  return [
    {
      files: ['src/**/*.{ts,tsx}'],
      ignores: ['src/**/*.test.{ts,tsx}', 'src/**/__tests__/**'],
      rules: {
        'no-restricted-imports': ['error', { patterns }],
      },
    },
  ];
}
