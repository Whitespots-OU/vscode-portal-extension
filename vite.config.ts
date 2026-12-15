import {defineConfig} from 'vite'

import {alias} from './build/brand'
import {pluginPackage} from './build/pluginPackage'

export default defineConfig({
  plugins: [pluginPackage],
  build: {
    lib: {
      entry: 'src/extension.ts',
      formats: ['cjs'],
      fileName: 'extension',
    },
    rollupOptions: {
      external: ['vscode', 'util', 'path', 'fs', 'fs/promises', 'child_process', 'crypto', 'readline'],
    },
    outDir: 'extension',
    sourcemap: true,
    minify: false,
  },
  resolve: {
    alias,
  },
  define: {
    'process.env.NODE_ENV': '"production"',
  },
})