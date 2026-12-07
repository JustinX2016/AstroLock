import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const sharedProxy = {
  '/rpc/onyx': {
    target: 'https://rpc.onyx.testnets.gno.land:443',
    changeOrigin: true,
    secure: true,
    rewrite: (path: string) => path.replace(/^\/rpc\/onyx/, ''),
  },
  '/rpc/local': {
    target: 'http://127.0.0.1:26657',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/rpc\/local/, ''),
  },
  '/gnoweb': {
    target: 'http://127.0.0.1:8888',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/gnoweb/, ''),
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: sharedProxy,
  },
  preview: {
    port: 4173,
    proxy: sharedProxy,
  },
});
