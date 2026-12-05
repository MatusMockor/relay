const WORKER_MODULES = [
  '@relay/client',
  '@relay/mobile-core',
  '@relay/react-native-node',
  '@relay/local-runtime',
  '@relay/store-sqlite',
  '@relay/mail-core',
  '@relay/engine',
  '@relay/shared',
];

export default function babelConfig(api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { worklets: false, reanimated: false }]],
    plugins: [
      [
        'react-native-worklets/plugin',
        {
          bundleMode: true,
          strictGlobal: true,
          importForwarding: { relativePaths: ['src/core'], moduleNames: WORKER_MODULES },
        },
      ],
    ],
  };
}
