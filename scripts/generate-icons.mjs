import { mkdirSync, writeFileSync } from 'fs'
import { deflateSync } from 'zlib'
import { resolve } from 'path'

const buildDir = resolve(process.cwd(), 'build')
mkdirSync(buildDir, { recursive: true })

// Minimalist Swiss-horology Daymark emblem:
// Warm alabaster square, deep obsidian meridian ring, sunlit burnt-terracotta beacon point.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none">
  <rect x="12" y="12" width="232" height="232" rx="52" fill="#191816"/>
  <rect x="16" y="16" width="224" height="224" rx="48" stroke="#F7F5F0" stroke-opacity="0.14" stroke-width="2"/>
  <circle cx="128" cy="128" r="68" stroke="#F2F0EA" stroke-width="6" stroke-opacity="0.9"/>
  <line x1="128" y1="42" x2="128" y2="214" stroke="#F2F0EA" stroke-width="4" stroke-linecap="round" stroke-opacity="0.35"/>
  <line x1="60" y1="128" x2="196" y2="128" stroke="#F2F0EA" stroke-width="3" stroke-linecap="round" stroke-opacity="0.22"/>
  <circle cx="128" cy="96" r="17" fill="#D97C54"/>
  <circle cx="128" cy="128" r="5" fill="#F7F5F0"/>
</svg>
`
writeFileSync(resolve(buildDir, 'icon.svg'), svg, 'utf8')

// Pure Node PNG encoder (no native binary deps)
function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
    }
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function renderDaymarkPng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  const cx = size / 2
  const cy = size / 2
  const radiusOuter = size * 0.44
  const corner = size * 0.2
  const ringR = size * 0.27
  const ringThick = Math.max(1.5, size * 0.03)
  const sunCy = size * 0.375
  const sunR = size * 0.072

  const blend = (dst, src, a) => Math.round(dst * (1 - a) + src * a)

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1)
    raw[rowStart] = 0
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4
      // Signed distance to rounded rect centered at (cx, cy)
      const qx = Math.abs(x + 0.5 - cx) - (radiusOuter - corner)
      const qy = Math.abs(y + 0.5 - cy) - (radiusOuter - corner)
      const distRect =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - corner

      if (distRect > 1) {
        raw[idx] = 0
        raw[idx + 1] = 0
        raw[idx + 2] = 0
        raw[idx + 3] = 0
        continue
      }

      const bgAlpha = Math.max(0, Math.min(1, 0.5 - distRect))
      let r = 25
      let g = 24
      let b = 22
      const a = Math.round(bgAlpha * 255)

      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const distCenter = Math.hypot(dx, dy)

      // Subtle vertical meridian hairline
      const lineDist = Math.abs(dx)
      if (lineDist < size * 0.014 && Math.abs(dy) < size * 0.34) {
        const la = 0.32 * Math.max(0, 1 - lineDist / (size * 0.014))
        r = blend(r, 242, la)
        g = blend(g, 240, la)
        b = blend(b, 234, la)
      }

      // Main compass ring
      const ringDist = Math.abs(distCenter - ringR)
      if (ringDist < ringThick) {
        const ra = 0.92 * Math.max(0, 1 - Math.max(0, ringDist - ringThick * 0.45) / (ringThick * 0.55))
        r = blend(r, 242, ra)
        g = blend(g, 240, ra)
        b = blend(b, 234, ra)
      }

      // Sunlit burnt-terracotta Daymark point
      const sunDist = Math.hypot(x + 0.5 - cx, y + 0.5 - sunCy)
      if (sunDist < sunR + 1) {
        const sa = Math.max(0, Math.min(1, sunR + 0.5 - sunDist))
        r = blend(r, 217, sa)
        g = blend(g, 124, sa)
        b = blend(b, 84, sa)
      }

      raw[idx] = r
      raw[idx + 1] = g
      raw[idx + 2] = b
      raw[idx + 3] = a
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const idat = deflateSync(raw, { level: 9 })
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

// Wrap PNG inside a standard Windows ICO container (Vista+ PNG-in-ICO spec)
function createIcoFromPngs(entries) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(entries.length, 4)

  let offset = 6 + entries.length * 16
  const dirEntries = []
  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16)
    entry[0] = size >= 256 ? 0 : size
    entry[1] = size >= 256 ? 0 : size
    entry[2] = 0
    entry[3] = 0
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    dirEntries.push(entry)
    offset += png.length
  }
  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)])
}

const png256 = renderDaymarkPng(256)
const png64 = renderDaymarkPng(64)
const png32 = renderDaymarkPng(32)
const png16 = renderDaymarkPng(16)

writeFileSync(resolve(buildDir, 'icon.png'), png256)
writeFileSync(resolve(buildDir, 'tray.png'), png32)
writeFileSync(
  resolve(buildDir, 'icon.ico'),
  createIcoFromPngs([
    { size: 16, png: png16 },
    { size: 32, png: png32 },
    { size: 64, png: png64 },
    { size: 256, png: png256 }
  ])
)

console.log('Generated Daymark icons in build/ (svg, png, tray.png, ico)')
