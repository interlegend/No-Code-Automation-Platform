import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'

const backendTarget = process.env.VITE_BACKEND_URL || 'http://localhost:3001'

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    cloudflare(),
  ],
  server: {
    host: '0.0.0.0',
    port: Number(process.env.VITE_PORT) || 3000,
    strictPort: true,
    allowedHosts: 'all',
    proxy: {
      '/api': backendTarget,
      '/create-automation': {
        target: backendTarget,
        bypass(req) {
          if (req.method === 'GET' && req.headers.accept?.includes('text/html')) {
            return req.url;
          }
        },
      },
      '/run-automation': backendTarget,
      '/browser': backendTarget,
    },
    watch: {
      usePolling: true,
      interval: 100,
    },
  },
})
