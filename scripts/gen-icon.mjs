import sharp from 'sharp'
import pngToIco from 'png-to-ico'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const svg = readFileSync(join(root, 'build', 'icon.svg'))
const out = join(root, 'build')
mkdirSync(out, { recursive: true })

const sizes = [16, 24, 32, 48, 64, 128, 256]
const bufs = []
for (const s of sizes) {
  const png = await sharp(svg, { density: 384 }).resize(s, s, { fit: 'contain' }).png().toBuffer()
  bufs.push(png)
  writeFileSync(join(out, `icon-${s}.png`), png)
}
// 512 master png (linux / fallback)
const png512 = await sharp(svg, { density: 384 }).resize(512, 512).png().toBuffer()
writeFileSync(join(out, 'icon.png'), png512)

const ico = await pngToIco(bufs)
writeFileSync(join(out, 'icon.ico'), ico)
console.log('Wrote build/icon.ico (', sizes.join(','), ') and build/icon.png (512)')
