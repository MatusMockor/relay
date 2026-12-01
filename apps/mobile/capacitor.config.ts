import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.relay.mobile.dev',
  appName: 'Relay',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#0b0d12',
  },
  plugins: {
    Keyboard: { resize: 'native' },
  },
};

export default config;
