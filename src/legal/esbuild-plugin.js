// For node tests that bundle screens with esbuild (never imported by the app): loads the
// legal texts the way Vite does. `./x.md?raw` becomes the file's text, and legal.js's
// import.meta.glob('./*.md') becomes loaders for the .md files that exist in this folder.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const legalTextsPlugin = {
  name: 'legal-texts',
  setup(b) {
    b.onResolve({ filter: /\.md\?raw$/ }, (args) => ({ path: join(args.resolveDir, args.path.replace(/\?raw$/, '')), namespace: 'raw-md' }))
    b.onLoad({ filter: /.*/, namespace: 'raw-md' }, (args) => ({ contents: readFileSync(args.path, 'utf8'), loader: 'text' }))
    b.onLoad({ filter: /[\\/]legal[\\/]legal\.js$/ }, (args) => {
      const dir = dirname(args.path)
      const files = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => [`./${f}`, readFileSync(join(dir, f), 'utf8')]))
      const loaders = `{${Object.entries(files).map(([k, v]) => `${JSON.stringify(k)}: () => Promise.resolve(${JSON.stringify(v)})`).join(',')}}`
      const code = readFileSync(args.path, 'utf8').replace(/import\.meta\.glob\([^)]*\)/, loaders)
      return { contents: code, loader: 'js', resolveDir: dir }
    })
  },
}
