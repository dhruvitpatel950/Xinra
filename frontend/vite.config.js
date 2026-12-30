import { readdirSync, readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// pdf.js loads these files only for a PDF that needs them, such as one without its own fonts.
const pdfFiles = {
  name: 'pdf-files',
  apply: 'build',
  generateBundle() {
    for (const folder of ['cmaps', 'iccs', 'standard_fonts', 'wasm']) {
      const path = `node_modules/pdfjs-dist/${folder}`
      for (const file of readdirSync(path)) {
        this.emitFile({ type: 'asset', fileName: `pdfjs/${folder}/${file}`, source: readFileSync(`${path}/${file}`) })
      }
    }
  },
}

export default defineConfig({
  build: { assetsInlineLimit: 0 }, // the security rules block files that are written inside the CSS
  plugins: [react(), tailwindcss(), pdfFiles],
  // In development, send API requests to the backend on port 8000.
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
})
