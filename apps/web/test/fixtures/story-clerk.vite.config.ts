import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import appConfig from '../../vite.config'

// Browser-only build. Keep fixture assets separate from the deployable client.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { ...appConfig.environments?.client?.build, outDir: 'dist/story-clerk' },
  resolve: {
    dedupe: appConfig.resolve?.dedupe,
    alias: [
      { find: '@', replacement: fileURLToPath(new URL('../../src', import.meta.url)) },
      { find: /^@clerk\/react$/, replacement: fileURLToPath(new URL('./story-clerk.tsx', import.meta.url)) },
    ],
  },
})
