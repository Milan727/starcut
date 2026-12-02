import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // heic-to is lazy-loaded only for HEIC files, so its size never hits first paint.
  build: { chunkSizeWarningLimit: 4000 },
})
