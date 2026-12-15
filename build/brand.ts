import {existsSync} from 'fs'
import {resolve} from 'path'

export const BRAND = process.env.BRAND ?? 'whitespots'

export const brandDir = resolve('brands', BRAND)

export const BRAND_FILES = ['brand.json', 'logo.png', 'activity.svg']

const missing = BRAND_FILES.filter(file => !existsSync(resolve(brandDir, file)))

if (missing.length) throw new Error(`Brand ${ BRAND } lacks ${ missing.join(', ') } in ${ brandDir }`)

export const brandReadme = existsSync(resolve(brandDir, 'README.md')) ? resolve(brandDir, 'README.md') : resolve('README.md')

export const alias = {
  '@brand': brandDir,
  '@': resolve('src'),
}
