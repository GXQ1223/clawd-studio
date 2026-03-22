import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/components/ui/**',
        'src/main.tsx',
        'src/vite-env.d.ts',
        'src/components/editor/**',
        'src/components/swipe-categories/Model3DCard.tsx',
        'src/lib/database.types.ts',
      ],
    },
  },
})
