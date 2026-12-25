import http from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { extname } from 'node:path'

const types = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.webp':'image/webp',
  '.woff2':'font/woff2', '.jpeg':'image/jpeg', '.svg':'image/svg+xml', '.txt':'text/plain', '.mp4':'video/mp4'}
const port = Number(process.env.PORT || 4173)

// Browsers request one byte range at a time when seeking through video.
// Ignore unsupported units and multipart ranges, serving the full file.
function byteRange(header, size) {
  if (!header || !/^bytes=/i.test(header) || header.includes(',')) return null
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header)
  if (!match || (!match[1] && !match[2])) return false
  const [, first, last] = match
  const start = first ? Number(first) : Math.max(0, size - Number(last))
  const end = first && last ? Math.min(size - 1, Number(last)) : size - 1
  if (start > end || start >= size) return false
  return {start, end}
}

http.createServer(async (req,res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, {Allow:'GET, HEAD'}).end()
    return
  }
  let path
  try { path = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html' }
  catch { res.writeHead(400).end(); return }
  if (!/^(index\.html|styles\.css|script\.js|assets\/dhira-logo\.jpeg|assets\/web\/[\w.-]+)$/.test(path)) {
    res.writeHead(404).end()
    return
  }
  try {
    const file = await stat(path)
    if (!file.isFile()) return res.writeHead(404).end()
    const { size } = file
    const modified = file.mtime.toUTCString()
    const headers = {
      'Content-Type': types[extname(path)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Last-Modified': modified,
      'Accept-Ranges': 'bytes',
      'Content-Length': size
    }
    if (req.method === 'HEAD') return res.writeHead(200, headers).end()
    const validator = req.headers['if-range']
    const range = validator && validator !== modified ? null : byteRange(req.headers.range, size)
    if (range === false) {
      return res.writeHead(416, {'Content-Range': 'bytes */' + size, 'Content-Length': 0, 'Accept-Ranges': 'bytes'}).end()
    }
    if (range) {
      headers['Content-Range'] = 'bytes ' + range.start + '-' + range.end + '/' + size
      headers['Content-Length'] = range.end - range.start + 1
    }
    res.writeHead(range ? 206 : 200, headers)
    // Stop reading as soon as a new seek cancels this response.
    await pipeline(createReadStream(path, range || undefined), res)
  } catch {
    if (!res.headersSent) res.writeHead(404).end()
    else res.destroy()
  }
}).listen(port, '127.0.0.1', () => console.log('Preview at http://127.0.0.1:'+port))
