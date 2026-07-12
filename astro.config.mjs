// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import node from '@astrojs/node';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  vite: {
    plugins: [basicSsl(), tailwindcss()],
    server: { https: true },
  },
  security: { checkOrigin: false },
  devToolbar: { enabled: false },
  adapter: node({ mode: 'standalone' }),
});
