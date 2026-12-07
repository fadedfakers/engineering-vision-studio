/**
 * host.js — DSH 动态 Cordis 插件的「宿主半边」源码。
 *
 * 这是一个函数体：DSH 的动态插件求值器把它当作 `code.host` 执行，返回值是一个 Cordis Plugin 对象。
 * 它负责：
 *   1. 在 DSH 自带的 HTTP 服务上注册同源前缀路由 `/evs-studio`，把工作区里的
 *      EngineeringVisionStudio 目录当作静态站提供出来（编辑器、第0章成品、组件、素材都能访问）；
 *   2. 提供包私有 RPC：status / pages / reloadRoot，供客户端半边调用。
 *
 * 依赖的 Host 服务（通过 ctx.get 读取，缺失时安全退出）：
 *   - webServer：路由注册
 *   - fs：读取文件（resolve / stat / readBytes / readText）
 *
 * 本项目根目录需包含（路由会自动探测，也可改 CANDIDATES）：
 *   exports/chapter-00-intro/index.html
 *   projects/chapter-00-intro/project.json
 */

const STUDIO_ROUTE = '/evs-studio'
const CANDIDATES = [
  'C:/Users/Administrator/Desktop/cv/EngineeringVisionStudio',
  'EngineeringVisionStudio',
  'cv/EngineeringVisionStudio',
  '../cv/EngineeringVisionStudio',
]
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

function extensionOf(path) {
  const match = /\.[A-Za-z0-9]+$/.exec(path || '')
  return match ? match[0].toLowerCase() : ''
}

return {
  apply(ctx) {
    const webServer = ctx.get('webServer')
    const fs = ctx.get('fs')
    if (webServer === undefined || fs === undefined) {
      console.error('[evs-studio] 缺少 webServer 或 fs 服务')
      return
    }

    let root = null
    let rootError = null
    let probing = null

    async function probeRoot() {
      for (const candidate of CANDIDATES) {
        try {
          const dir = await fs.resolve(candidate)
          const info = await fs.stat(dir)
          if (!info || info.type !== 'directory') continue
          const markerPath = candidate.replace(/\/+$/, '') + '/exports/chapter-00-intro/index.html'
          const marker = await fs.resolve(markerPath)
          const markerInfo = await fs.stat(marker)
          if (markerInfo && markerInfo.type === 'file') return candidate.replace(/\\/g, '/')
        } catch (err) {
          /* 试下一个候选 */
        }
      }
      return null
    }

    async function ensureRoot() {
      if (root) return root
      if (!probing) {
        probing = probeRoot().then((found) => {
          probing = null
          root = found
          if (!found) {
            rootError = '找不到 EngineeringVisionStudio 目录（需要包含 exports/chapter-00-intro/index.html）。'
          }
          return found
        })
      }
      return probing
    }

    async function handler(req, res) {
      try {
        const urlPath = String(req.url || '').split('?')[0]
        if (!urlPath.startsWith(STUDIO_ROUTE)) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
          res.end('not found')
          return
        }
        const currentRoot = await ensureRoot()
        if (!currentRoot) {
          res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end('<!doctype html><meta charset="utf-8"><body style="font:14px/1.6 system-ui;padding:28px"><h3>教材工作台：找不到教材目录</h3><p>' + rootError + '</p></body>')
          return
        }

        let rel = decodeURIComponent(urlPath.slice(STUDIO_ROUTE.length))
        if (rel === '') rel = '/'
        if (rel.indexOf('..') >= 0 || rel.indexOf('\\') >= 0) {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
          res.end('forbidden')
          return
        }
        if (rel === '/') {
          res.writeHead(302, { Location: STUDIO_ROUTE + '/exports/chapter-00-intro/index.html' })
          res.end()
          return
        }

        let filePath = currentRoot + rel
        let target = await fs.resolve(filePath)
        let info = await fs.stat(target)
        if (!info) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
          res.end('404 ' + rel)
          return
        }
        if (info.type === 'directory') {
          filePath = filePath.replace(/\/$/, '') + '/index.html'
          target = await fs.resolve(filePath)
          info = await fs.stat(target)
        }
        if (!info || info.type !== 'file') {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
          res.end('404 ' + rel)
          return
        }

        const bytes = await fs.readBytes(target, undefined, 32 * 1024 * 1024)
        const headers = {
          'Content-Type': MIME[extensionOf(filePath)] || 'application/octet-stream',
          'Cache-Control': 'no-store',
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

    ctx.effect(() => webServer.register({ kind: 'prefix', path: STUDIO_ROUTE, handler }))

    harness.handle('status', async () => {
      const found = await ensureRoot()
      return { ok: !!found, root: found, route: STUDIO_ROUTE, error: found ? null : rootError }
    })

    harness.handle('reloadRoot', async () => {
      root = null
      rootError = null
      const found = await ensureRoot()
      return { ok: !!found, root: found, error: found ? null : rootError }
    })

    harness.handle('pages', async () => {
      const found = await ensureRoot()
      if (!found) return { ok: false, error: rootError, pages: [] }
      try {
        const target = await fs.resolve(found + '/projects/chapter-00-intro/project.json')
        const text = await fs.readText(target)
        const project = JSON.parse(text)
        const pages = (project.pages || []).map((page, index) => ({
          id: page.id,
          title: page.title,
          file: String(index + 1).padStart(2, '0') + '-' + page.slug + '.html',
        }))
        const meta = project.meta || {}
        return { ok: true, book: meta.title || '数字教材', pages }
      } catch (err) {
        return { ok: false, error: String((err && err.message) || err), pages: [] }
      }
    })

    console.log('[evs-studio] host ready, route = ' + STUDIO_ROUTE)
  },
}
