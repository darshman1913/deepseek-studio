/* Standalone Vite config for iterating the renderer in a plain browser (dev mock active).
   Not used by the packaged app - electron.vite.config.ts handles that. */
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  resolve: { alias: { '@': resolve(__dirname, 'src/renderer/src') } },
  plugins: [react()],
  server: { port: 5190, strictPort: true }
})
