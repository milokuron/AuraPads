import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { host, port } from './scripts/address.mjs'

export default defineConfig({
  plugins: [react(), tailwind()],
  server: { host, port, strictPort: true },
  preview: { host, port, strictPort: true },
})
