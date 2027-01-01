import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  server: { port: 5190, allowedHosts: true },
  plugins: [cloudflare({ persistState: { path: '../../.wrangler/shared-state' } }), react()],
  environments: {
    client: {
      build: {
        rolldownOptions: {
          // The landing, and the same page without the landing's text in it for reviews and the desk.
          input: { index: 'index.html', app: 'app.html' },
        },
      },
    },
  },
  // Workspace packages are consumed as source and could bring a second React.
  resolve: { dedupe: ['react', 'react-dom'] },
})
