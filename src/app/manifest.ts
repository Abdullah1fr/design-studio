import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Design Studio',
    short_name: 'Design Studio',
    description: 'Design Studio — استوديو التصميم',
    start_url: '/',
    display: 'standalone',
    background_color: '#0F1015',
    theme_color: '#0F1015',
    icons: [
      { src: '/brand/ds-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/brand/ds-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/brand/ds-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
