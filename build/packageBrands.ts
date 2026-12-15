import {execFileSync} from 'child_process'
import {mkdirSync, readdirSync} from 'fs'
import {resolve} from 'path'

const wanted = process.argv.slice(2)
const brands = wanted.length ? wanted : readdirSync('brands', {withFileTypes: true}).filter(entry => entry.isDirectory()).map(entry => entry.name)
const outDir = resolve('dist')

mkdirSync(outDir, {recursive: true})

for (const brand of brands) {
  const out = resolve(outDir, `${ brand }.vsix`)

  execFileSync('npx', ['vite', 'build'], {stdio: 'inherit', env: {...process.env, BRAND: brand}})
  execFileSync('npx', ['vsce', 'package', '--no-dependencies', '--allow-missing-repository', '--out', out], {stdio: 'inherit', cwd: resolve('extension')})
}
