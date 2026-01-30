import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'https://pakowanie.reperaturki.pl',
        changeOrigin: true,
        secure: true, // backend ma HTTPS
        ws: true, // jeśli masz sockety
      },
    },
  },
});
