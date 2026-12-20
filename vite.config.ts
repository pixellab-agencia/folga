import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// No GitHub Pages a app vive em /<repositório>/.
const base = process.env.BASE ?? '/'
export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['icone.svg', 'icone-180.png', 'push-sw.js'],
    workbox: { importScripts: ['push-sw.js'], globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['**/*latin-ext*', '**/*italic*'] },
    manifest: {
      name: 'Folga', short_name: 'Folga', description: 'Controlo pessoal de rendimentos, despesas e dívidas.', lang: 'pt-PT',
      display: 'standalone', start_url: base, scope: base, background_color: '#eff3f8', theme_color: '#14264a',
      icons: [
        { src: 'icone-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icone-mascara.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
  })],
})
