import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // Default base is for GitHub Pages. The Capacitor app build sets
  // CAP_BASE (e.g. './') because assets are served from the app root.
  base: process.env.CAP_BASE ?? '/daystreak/',
  plugins: [react(), tailwindcss()],
})
