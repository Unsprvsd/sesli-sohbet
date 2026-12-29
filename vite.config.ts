import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { crc32 } from 'node:zlib'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { resolve } from 'node:path'

/**
 * Dev only: the ASCII studio (ascii-studio.html) saves "Final" values here.
 * POST /__studio/final  { id: "seagull", values: { "render.size": 0.06, ... } }
 * -> merged into src/ascii/final.json. Only from this computer (not the network).
 */
function studioSave(): Plugin {
  const file = resolve(__dirname, 'src/ascii/final.json')
  return {
    name: 'ascii-studio-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__studio/final', (req, res) => {
        const ip = req.socket.remoteAddress ?? ''
        const local = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1'
        if (req.method !== 'POST' || !local) {
          res.statusCode = 403
          res.end('only POST from this computer')
          return
        }
        let body = ''
        req.on('data', (c) => {
          body += c
          if (body.length > 200_000) req.destroy()
        })
        req.on('end', () => {
          try {
            const { id, values } = JSON.parse(body) as { id: string; values: Record<string, unknown> }
            if (!/^[a-z0-9-]{1,40}$/.test(id) || typeof values !== 'object' || !values) throw new Error('bad data')
            const all = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
            all[id] = values
            writeFileSync(file, JSON.stringify(all, null, 2) + '\n')
            res.end('ok')
          } catch (e) {
            res.statusCode = 400
            res.end(String(e))
          }
        })
      })
    },
  }
}

/**
 * Dev only: the reel maker (marketing/reel.html) renders a reel frame by frame.
 * POST /__marketing/start?name=reel          -> empty marketing/out/.frames-reel/
 * POST /__marketing/frame?name=reel&i=12     (body = jpeg) -> .frames-reel/00012.jpg
 * POST /__marketing/finish?name=reel&fps=30[&start=120&count=600]  -> ffmpeg -> marketing/out/reel.mp4
 *   (start / count = only that part of the take: the reel's "clean part only")
 *   (H.264, yuv420p: what Instagram wants), then the frames are deleted.
 * Only from this computer.
 */
/** standard video colours (what Instagram / phones expect): TV range, BT.709, tagged. Without
 *  this ffmpeg kept the JPEG frames' full range + old BT.601 untagged -> players showed it pale. */
const STD_COLOUR = 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p'
const STD_TAGS = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
  '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709:range=tv'] // also in the H.264 stream itself

function marketingSave(): Plugin {
  const dir = resolve(__dirname, 'marketing/out')
  return {
    name: 'marketing-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__marketing', (req, res) => {
        const ip = req.socket.remoteAddress ?? ''
        const local = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1'
        const url = new URL(req.url ?? '', 'http://x')
        const name = url.searchParams.get('name') ?? ''
        if (req.method !== 'POST' || !local || !/^[a-z0-9_-]{1,40}$/i.test(name)) {
          res.statusCode = 403
          res.end('only POST from this computer, with a simple name')
          return
        }
        const frames = resolve(dir, `.frames-${name}`)
        const fail = (e: unknown) => { res.statusCode = 500; res.end(String(e).slice(0, 400)) }
        if (url.pathname === '/start') {
          rmSync(frames, { recursive: true, force: true })
          mkdirSync(frames, { recursive: true })
          res.end('ok')
        } else if (url.pathname === '/frame') {
          const i = Number(url.searchParams.get('i'))
          if (!Number.isInteger(i) || i < 0 || i > 99_999) { fail('bad frame number'); return }
          const parts: Buffer[] = []
          req.on('data', (c: Buffer) => parts.push(c))
          req.on('end', () => {
            try {
              writeFileSync(resolve(frames, `${String(i).padStart(5, '0')}.jpg`), Buffer.concat(parts))
              res.end('ok')
            } catch (e) { fail(e) }
          })
        } else if (url.pathname === '/finish') {
          const fps = Math.min(60, Math.max(1, Number(url.searchParams.get('fps')) || 30))
          const mp4 = resolve(dir, `${name}.mp4`)
          // optional part of the take: start frame + frame count (reel "clean part only")
          const start = Math.max(0, Math.floor(Number(url.searchParams.get('start')) || 0))
          const count = Math.floor(Number(url.searchParams.get('count')) || 0)
          const part = count > 0 ? ['-frames:v', String(count)] : []
          const args = ['-y', '-framerate', String(fps), '-start_number', String(start), '-i', resolve(frames, '%05d.jpg'),
            ...part, '-vf', STD_COLOUR, '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', ...STD_TAGS, '-movflags', '+faststart', mp4]
          // big stderr limit (long takes print a lot of progress); on failure show ffmpeg's own last words
          // windowsHide: started from the background dev server, ffmpeg sometimes could not even start
          // (exit 0xC0000142 "DLL init failed", no output) when Windows tried to give it a console window
          execFile('ffmpeg', args, { maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (err, _out, errText) => {
            if (err) {
              const tail = String(errText ?? '').trim().split(/\r?\n|\r/).slice(-4).join(' | ')
              const log = `[marketing] ffmpeg failed for ${name}: ${err}\ncode ${(err as { code?: unknown }).code} signal ${(err as { signal?: unknown }).signal}\n${String(errText ?? '').slice(-4000)}`
              console.error(log)
              try { writeFileSync(resolve(dir, `.ffmpeg-error-${name}.txt`), log) } catch { /* only a debug aid */ }
              fail(`ffmpeg failed (frames kept in out/.frames-${name}): ${tail || err}`)
              return
            }
            rmSync(frames, { recursive: true, force: true })
            res.end(`saved marketing/out/${name}.mp4 (1080 x 1920, ${fps} fps, for Instagram)`)
          })
        } else if (url.pathname === '/look') {
          // the reel page's look on a recorded video, scene area only (top h px): same math as the
          // canvas filter brightness(b) contrast(c) saturate(s) -> <name>-look.mp4 (original kept)
          const num = (k: string, lo: number, hi: number, d: number) => Math.min(hi, Math.max(lo, Number(url.searchParams.get(k)) || d))
          const b = num('b', 0.1, 4, 1), c = num('c', 0.1, 4, 1), s = num('s', 0, 4, 1), h = Math.round(num('h', 2, 1920, 1152) / 2) * 2
          const src = resolve(dir, `${name}.mp4`)
          const out = resolve(dir, `${name}-look.mp4`)
          const ch = `clip(((val/255)*${b}-0.5)*${c}+0.5\\,0\\,1)*255`
          const filter = `[0:v]split[all][top];[top]crop=iw:${h}:0:0,lutrgb=r='${ch}':g='${ch}':b='${ch}',hue=s=${s}[t];[all][t]overlay=0:0,${STD_COLOUR}`
          const args = ['-y', '-i', src, '-filter_complex', filter, '-c:v', 'libx264', '-preset', 'slow', '-crf', '17',
            ...STD_TAGS, '-movflags', '+faststart', out]
          execFile('ffmpeg', args, { maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (err) => {
            if (err) { fail(`ffmpeg failed: ${String(err).slice(0, 300)}`); return }
            res.end(`saved marketing/out/${name}-look.mp4 (brightness ${b}, contrast ${c}, colour ${s}; scene area only)`)
          })
        } else {
          res.statusCode = 404
          res.end('unknown step')
        }
      })
    },
  }
}

/** The watch party extension as a zip next to the site (watch-party.zip), always made fresh
 *  from extension/. Plain zip without compression: a few small files, no library needed. */
function extensionZip(): Plugin {
  const make = () => {
    const dir = resolve(__dirname, 'extension')
    const parts: Buffer[] = []
    const list: Buffer[] = []
    let at = 0
    for (const file of readdirSync(dir).sort()) {
      const data = readFileSync(resolve(dir, file))
      const name = Buffer.from(file) // no folder inside: unzipping makes one already, two confused people (manifest not found)
      const info = Buffer.alloc(26) // the part both headers share
      info.writeUInt16LE(20, 0) // zip version
      info.writeUInt16LE(0x21, 8) // date 1980-01-01 (same files = same zip)
      info.writeUInt32LE(crc32(data), 10)
      info.writeUInt32LE(data.length, 14)
      info.writeUInt32LE(data.length, 18)
      info.writeUInt16LE(name.length, 22)
      const where = Buffer.alloc(14)
      where.writeUInt32LE(at, 10)
      parts.push(Buffer.from('PK\x03\x04'), info, name, data)
      list.push(Buffer.from('PK\x01\x02\x14\x00'), info, where, name)
      at += 30 + name.length + data.length
    }
    const index = Buffer.concat(list)
    const end = Buffer.alloc(22)
    end.write('PK\x05\x06', 'latin1')
    end.writeUInt16LE(parts.length / 4, 8)
    end.writeUInt16LE(parts.length / 4, 10)
    end.writeUInt32LE(index.length, 12)
    end.writeUInt32LE(at, 16)
    return Buffer.concat([...parts, index, end])
  }
  return {
    name: 'extension-zip',
    configureServer(server) {
      server.middlewares.use('/watch-party.zip', (_req, res) => {
        res.setHeader('content-type', 'application/zip')
        res.end(make())
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'watch-party.zip', source: make() })
    },
  }
}

// base './' so the built site works inside a GitHub Pages sub-folder
export default defineConfig({
  base: './',
  plugins: [react(), studioSave(), marketingSave(), extensionZip()],
})
