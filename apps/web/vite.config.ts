import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  plugins: [
    react(),
    {
      name: 'optional-widget-url-override',
      transformIndexHtml(html) {
        let out = html;
        if (process.env.VITE_AGENT_API_URL) {
          out = out.replace('http://localhost:3002', process.env.VITE_AGENT_API_URL);
        }
        if (process.env.VITE_AUTH_API_URL) {
          out = out.replace('http://localhost:8080', process.env.VITE_AUTH_API_URL);
        }
        if (process.env.VITE_AGENT_WEB_URL) {
          out = out.replace('http://localhost:5174', process.env.VITE_AGENT_WEB_URL);
        }
        return out;
      },
    },
  ],
  server: {
    port: 5173,
    strictPort: true,
  },
});
