/**
 * dsh-evs-studio —— 宿主半边
 *
 * 把工作区里的 EngineeringVisionStudio 目录在 DSH 自己的 HTTP 服务上挂成
 * 同源前缀路由 /evs-studio，供客户端半边用 iframe 打开：
 *
 *   /evs-studio/exports/chapter-00-intro/index.html   第0章成品
 *   /evs-studio/editor/index.html                     可视化编辑器
 *   /evs-studio/component-library/...                 交互组件
 *   /evs-studio/assets/...                            素材
 *   /evs-studio/projects/.../project.json             项目数据（客户端读页面清单）
 *
 * 根目录解析顺序：DSH_EVS_STUDIO_ROOT 环境变量 → 常见绝对路径 → 相对 DSH 进程 cwd。
 */

import { promises as nodeFs } from 'node:fs'
import { resolve as resolvePath, relative, join, extname } from 'node:path'

const ROUTE = '/evs-studio'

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
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
}

function candidateRoots() {
  const fromEnv = process.env.DSH_EVS_STUDIO_ROOT
  const cwd = process.cwd()
  const list = []
  if (fromEnv) list.push(resolvePath(fromEnv))
  list.push(
    'C:/Users/Administrator/Desktop/cv/EngineeringVisionStudio',
    join(cwd, 'EngineeringVisionStudio'),
    join(cwd, 'cv', 'EngineeringVisionStudio'),
    join(cwd, '..', 'cv', 'EngineeringVisionStudio'),
  )
  return [...new Set(list)]
}

async function isStudioRoot(dir) {
  try {
    const info = await nodeFs.stat(join(dir, 'exports', 'chapter-00-intro', 'index.html'))
    return info.isFile()
  } catch (err) {
    return false
  }
}

export const name = 'evs-studio'

export const inject = ['webServer']

export function apply(ctx) {
  let root = null
  let resolved = false

  async function ensureRoot() {
    if (resolved) return root
    resolved = true
    for (const candidate of candidateRoots()) {
      if (await isStudioRoot(candidate)) {
        root = resolvePath(candidate)
        console.log('[evs-studio] 根目录: ' + root)
        return root
      }
    }
    console.error(
      '[evs-studio] 找不到教材目录。设置 DSH_EVS_STUDIO_ROOT 环境变量，或把 EngineeringVisionStudio 放回 ' +
        candidateRoots().join(' / '),
    )
    return null
  }

  async function handler(req, res) {
    try {
      const urlPath = String(req.url || '').split('?')[0]
      if (!urlPath.startsWith(ROUTE)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('not found')
        return
      }

      const studioRoot = await ensureRoot()
      if (!studioRoot) {
        res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(
          '<!doctype html><meta charset="utf-8"><body style="font:14px/1.6 system-ui;padding:28px">' +
            '<h3>教材工作台：找不到教材目录</h3>' +
            '<p>请设置环境变量 DSH_EVS_STUDIO_ROOT 指向 EngineeringVisionStudio 目录后重启 DSH。</p></body>',
        )
        return
      }

      let rel = decodeURIComponent(urlPath.slice(ROUTE.length))
      if (rel === '') rel = '/'
      if (rel === '/') {
        res.writeHead(302, { Location: ROUTE + '/exports/chapter-00-intro/index.html' })
        res.end()
        return
      }

      const filePath = resolvePath(join(studioRoot, rel))
      const inside = relative(studioRoot, filePath)
      if (inside.startsWith('..') || inside.includes(':')) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('forbidden')
        return
      }

      let info
      try {
        info = await nodeFs.stat(filePath)
      } catch (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('404 ' + rel)
        return
      }
      if (info.isDirectory()) {
        res.writeHead(302, { Location: ROUTE + rel.replace(/\/$/, '') + '/index.html' })
        res.end()
        return
      }
      if (!info.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('404 ' + rel)
        return
      }

      const bytes = await nodeFs.readFile(filePath)
      const headers = {
        'Content-Type': MIME[extname(filePath).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Content-Length': String(bytes.length),
      }
      if (req.method === 'HEAD') {
        res.writeHead(200, headers)
        res.end()
        return
      }
      res.writeHead(200, headers)
      res.end(bytes)
    } catch (err) {
      try {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('500 ' + String((err && err.message) || err))
      } catch (ignored) {
        /* 响应已结束 */
      }
    }
  }

  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: ROUTE, handler }))
  console.log('[evs-studio] host plugin ready, route = ' + ROUTE)
}
