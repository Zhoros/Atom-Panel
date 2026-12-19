import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const svelteDir = resolve(__dirname, 'svelte')

// Dynamically find all .html files in the svelte directory
const input = {}
if (fs.existsSync(svelteDir)) {
  const files = fs.readdirSync(svelteDir)
  files.forEach((file) => {
    if (file.endsWith('.html')) {
      const name = file.replace(/\.html$/, '')
      input[name] = resolve(svelteDir, file)
    }
  })
}

export default defineConfig({
  root: './svelte',          // Treats your ./svelte folder as the source root
  plugins: [tailwindcss(), svelte()],
  build: {
    outDir: '../public',     // Outputs the compiled files to ./public relative to root
    emptyOutDir: true,       // Clears the public folder before each build
    minify: false,
    watch: {},               // Enables watch mode
    rollupOptions: {
      input,                 // Automatically injected html entries
    },
  },
})
