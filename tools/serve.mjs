/**
 * serve.mjs — 零依赖静态服务器，用于本地开发与验收。
 *
 * 用法：node tools/serve.mjs [port]    默认 http://127.0.0.1:4173/
 * 路由：
 *   /                 → 重定向到 /editor/
 *   /editor/          → 可视化编辑器
 *   /exports/<id>/    → 导出的静态教材
 *   /component-library/...  → 组件的独立调试页
 */
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { dirname, extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const port = Number(process.argv[2] || process.env.PORT || 4173)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
}

function safeJoin(base, urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0])
  const target = normalize(join(base, decoded))
  if (!target.startsWith(base + sep) && target !== base) return null
  return target
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.url === '/' || req.url === '') {
      res.writeHead(302, { Location: '/editor/' })
      res.end()
      return
    }
    let urlPath = req.url.split('?')[0]
    if (urlPath.endsWith('/')) urlPath += 'index.html'
    const target = safeJoin(root, urlPath)
    if (!target) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('非法路径')
      return
    }
    let info
    try {
      info = await stat(target)
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('404 未找到：' + urlPath)
      return
    }
    if (info.isDirectory()) {
      res.writeHead(302, { Location: urlPath.replace(/\/?$/, '/') })
      res.end()
      return
    }
    const type = MIME[extname(target).toLowerCase()] || 'application/octet-stream'
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    })
    createReadStream(target).pipe(res)
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('服务器错误：' + err.message)
  }
})

server.listen(port, '127.0.0.1', () => {
  console.log(`EVS 静态服务已启动：http://127.0.0.1:${port}/`)
  console.log(`  编辑器：   http://127.0.0.1:${port}/editor/`)
  console.log(`  发布页：   http://127.0.0.1:${port}/exports/chapter-00-intro/index.html`)
  console.log(`  组件调试： http://127.0.0.1:${port}/component-library/camera-model/index.html`)
})
