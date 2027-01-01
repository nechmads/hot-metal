import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** The landing page as a module Node can run. scripts/prerender.mjs puts what it renders into dist/client/index.html. */
export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom'] },
  build: { ssr: 'src/prerender.tsx', outDir: 'dist/prerender', emptyOutDir: true, copyPublicDir: false },
})
