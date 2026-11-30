import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { mobileCspPlugin } from './mobile-csp';

export default defineConfig({
  plugins: [react(), mobileCspPlugin()],
  build: { target: 'safari16.4', assetsInlineLimit: 0 },
});
