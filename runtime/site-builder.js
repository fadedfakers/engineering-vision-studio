/**
 * site-builder.js — 把项目 JSON 组装成可独立浏览的静态网页。
 *
 * 同一份代码被两处复用：
 *   - tools/build-export.mjs（Node，写入 exports/ 目录）
 *   - editor/js/exporter.js（浏览器，打包成 zip 下载）
 * 因此"命令行导出的结果"和"编辑器里点导出得到的结果"完全一致。
 *
 * 产物是一个相对路径的静态站点：双击 index.html 即可阅读，不需要任何服务器。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EVSSite = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function slugify(input, fallback) {
    var s = String(input || '')
      .toLowerCase()
      .replace(/[\s_]+/g, '-')
      .replace(/[^a-z0-9\u4e00-\u9fa5-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    if (!s) s = fallback || 'page';
    return s;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function pageFile(page, index) {
    return pad2(index + 1) + '-' + slugify(page.slug || page.title, 'page') + '.html';
  }

  function walkText(value, acc) {
    if (typeof value === 'string') acc.push(value);
    else if (Array.isArray(value)) value.forEach(function (v) { return walkText(v, acc); });
    else if (value && typeof value === 'object') {
      Object.keys(value).forEach(function (k) {
        if (k === 'src' || k === 'tex' || k === 'id') return;
        walkText(value[k], acc);
      });
    }
    return acc;
  }

  function readingMinutes(page) {
    var chars = walkText(page.blocks || [], []).join('').length;
    return Math.max(1, Math.round(chars / 380));
  }

  function pageComponents(page) {
    return (page.blocks || []).filter(function (b) { return b.type === 'component'; });
  }

  function assetExt(src) {
    var m = /\.([a-z0-9]+)(?:\?|$)/i.exec(String(src || ''));
    return m ? m[1].toLowerCase() : 'bin';
  }

  /**
   * @param {object} project 教材项目（projects/<id>/project.json）
   * @param {object} options
   *   components  {id: 组件登记} 映射
   *   renderer    {renderBlocks, outline} 渲染内核（Node 传入 require 结果）
   *   readerCss   reader.css 文本
   *   readerJs    reader.js 文本
   *   version     平台版本号
   * @returns {{files: Array<{path:string,kind:string,content:string}>, warnings: string[]}}
   */
  function buildSite(project, options) {
    options = options || {};
    var renderer = options.renderer;
    var components = options.components || {};
    var warnings = [];
    var files = [];

    var pages = (project.pages || []).slice();
    if (!pages.length) throw new Error('项目没有任何页面，无法导出。');

    var bookTitle = (project.meta && project.meta.title) || '工程视觉数字教材';
    var chapterLabel = (project.meta && project.meta.chapterLabel) || '';
    var author = (project.meta && project.meta.author) || '';
    var version = (project.meta && project.meta.version) || '0.1.0';
    var updated = (project.meta && project.meta.updated) || '';

    // 上传资源：项目中以 asset:<id> 引用的图片，导出为 assets/media/<id>.<ext>
    var uploadedAssets = {};
    (project.assets || []).forEach(function (a) {
      if (!a || !a.id || !a.data) return;
      var ext = a.ext || assetExt(a.name || 'png');
      var path = 'assets/media/' + a.id + '.' + ext;
      uploadedAssets['asset:' + a.id] = path;
      files.push({ path: path, kind: 'base64', content: a.data });
    });

    function resolveAsset(src) {
      if (typeof src === 'string' && src.indexOf('asset:') === 0) {
        return uploadedAssets[src] || '';
      }
      return null;
    }

    // 缺组件的引用要给出明确告警，而不是导出后一片空白
    pages.forEach(function (page) {
      pageComponents(page).forEach(function (b) {
        if (!components[b.componentId]) {
          warnings.push('页面《' + page.title + '》引用了未登记的组件：' + b.componentId);
        }
      });
    });

    var pageFiles = pages.map(pageFile);

    function renderToc(currentIndex) {
      // 目录里的 aria-current 只标当前页
      return pages
        .map(function (page, i) {
          return (
            '<a class="toc-item" href="' + pageFiles[i] + '"' + (i === currentIndex ? ' aria-current="page"' : '') + '>' +
            '<span class="num">' + pad2(i + 1) + '</span><span>' + esc(page.title) + '</span></a>'
          );
        })
        .join('');
    }

    function header(currentIndex) {
      var prev =
        currentIndex > 0
          ? '<a href="' + pageFiles[currentIndex - 1] + '">← 上一页</a>'
          : '<a href="#" aria-disabled="true">← 上一页</a>';
      var next =
        currentIndex < pages.length - 1
          ? '<a href="' + pageFiles[currentIndex + 1] + '">下一页 →</a>'
          : '<a href="index.html">回到封面 →</a>';
      return (
        '<header class="site-header">' +
        '<a class="brand" href="index.html">' + esc(bookTitle) +
        (chapterLabel ? ' <small>' + esc(chapterLabel) + '</small>' : '') +
        '</a>' +
        '<span class="header-spacer"></span>' +
        '<span class="page-count">' + pad2(currentIndex + 1) + ' / ' + pad2(pages.length) + '</span>' +
        '<button class="toc-toggle" data-toc-toggle aria-expanded="false" aria-controls="toc">目录</button>' +
        '<nav class="header-nav" aria-label="翻页">' + prev + next + '</nav>' +
        '</header>' +
        '<nav class="toc" id="toc" data-open="false" aria-label="全书目录">' +
        '<p class="toc-heading">' + esc(bookTitle) + (chapterLabel ? ' · ' + esc(chapterLabel) : '') + '</p>' +
        '<div class="toc-grid">' + renderToc(currentIndex) + '</div>' +
        '<div class="toc-sub" data-page-outline></div>' +
        '</nav>'
      );
    }

    function pageHtml(page, index) {
      var ctx = {
        mode: 'reader',
        base: '',
        componentBase: 'component-library/',
        components: components,
        resolveAsset: resolveAsset,
      };
      var blocks = renderer.renderBlocks(page.blocks || [], ctx);
      var comps = pageComponents(page).length;
      var prevLink =
        index > 0
          ? '<a class="prev" href="' + pageFiles[index - 1] + '"><span>上一页</span><strong>' + esc(pages[index - 1].title) + '</strong></a>'
          : '<a class="prev" href="index.html"><span>返回</span><strong>章节封面</strong></a>';
      var nextLink =
        index < pages.length - 1
          ? '<a class="next" href="' + pageFiles[index + 1] + '"><span>下一页</span><strong>' + esc(pages[index + 1].title) + '</strong></a>'
          : '<a class="next" href="index.html"><span>本章结束</span><strong>回到封面</strong></a>';

      return (
        '<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
        '<title>' + esc(page.title) + ' · ' + esc(bookTitle) + '</title>\n' +
        (page.summary ? '<meta name="description" content="' + esc(page.summary) + '">\n' : '') +
        '<meta name="generator" content="EngineeringVisionStudio ' + esc(options.version || '0.1.0') + '">\n' +
        '<link rel="icon" href="data:,">\n' +
        '<link rel="stylesheet" href="runtime/reader.css">\n' +
        '</head>\n<body id="top" data-page-id="' + esc(page.id) + '">\n' +
        '<a class="skip-link" href="#main">跳到正文</a>\n' +
        '<div class="progress" aria-hidden="true"></div>\n' +
        header(index) + '\n' +
        '<main class="article" id="main">\n' +
        '<p class="eyebrow">' + esc(chapterLabel || bookTitle) + ' · 第 ' + (index + 1) + ' 节</p>\n' +
        '<header class="article-header">\n<h1>' + esc(page.title) + '</h1>\n' +
        (page.summary ? '<p class="lede">' + esc(page.summary) + '</p>\n' : '') +
        '</header>\n' +
        '<div class="page-meta">' +
        '<span>更新于 ' + esc(updated || '—') + '</span>' +
        '<span>阅读约 ' + readingMinutes(page) + ' 分钟</span>' +
        (comps ? '<span>交互实验 ' + comps + ' 个</span>' : '<span>图文小节</span>') +
        '</div>\n' +
        blocks + '\n' +
        '<nav class="article-nav" aria-label="页脚翻页">' + prevLink + nextLink + '</nav>\n' +
        '<footer class="footer"><span>' + esc(bookTitle) + ' · ' + esc(author) + '</span>' +
        '<span>EngineeringVisionStudio 导出 · v' + esc(version) + '</span></footer>\n' +
        '</main>\n<script src="runtime/reader.js" defer></script>\n</body>\n</html>\n'
      );
    }

    function coverHtml() {
      var cover = (project.meta && project.meta.cover) || {};
      var list = pages
        .map(function (page, i) {
          var comps = pageComponents(page);
          var tag = comps.length
            ? (components[comps[0].componentId] && components[comps[0].componentId].name) || '交互实验'
            : page.tag || '';
          return (
            '<a class="page-card" href="' + pageFiles[i] + '">' +
            '<span class="num">' + pad2(i + 1) + '</span>' +
            '<span><strong>' + esc(page.title) + '</strong>' +
            '<small>' + esc(page.summary || '') + '</small></span>' +
            (tag ? '<span class="tag">' + esc(tag) + '</span>' : '<span></span>') +
            '</a>'
          );
        })
        .join('');
      var objectives = (cover.objectives || [])
        .map(function (o) {
          return '<li>' + esc(o) + '</li>';
        })
        .join('');
      var heroSrc = cover.hero || 'assets/img/hero-site.svg';

      return (
        '<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
        '<title>' + esc(bookTitle) + (chapterLabel ? ' · ' + esc(chapterLabel) : '') + '</title>\n' +
        (cover.abstract ? '<meta name="description" content="' + esc(cover.abstract) + '">\n' : '') +
        '<meta name="generator" content="EngineeringVisionStudio ' + esc(options.version || '0.1.0') + '">\n' +
        '<link rel="icon" href="data:,">\n' +
        '<link rel="stylesheet" href="runtime/reader.css">\n' +
        '</head>\n<body id="top">\n' +
        '<a class="skip-link" href="#main">跳到正文</a>\n' +
        '<header class="cover-hero"><img src="' + esc(heroSrc) + '" alt="工程现场">' +
        '</header>\n' +
        '<div class="cover-body" id="main">\n' +
        '<p class="eyebrow">工程视觉 · 数字教材</p>\n' +
        '<h1 class="cover-title"><span>' + esc(bookTitle) + '</span></h1>\n' +
        (cover.subtitle ? '<p class="cover-sub">' + esc(cover.subtitle) + '</p>\n' : '') +
        '<div class="cover-meta">' +
        '<span>作者 <strong>' + esc(author) + '</strong></span>' +
        '<span>版本 <strong>v' + esc(version) + '</strong></span>' +
        '<span>更新 <strong>' + esc(updated) + '</strong></span>' +
        '<span><strong>' + pages.length + '</strong> 个页面</span>' +
        '</div>\n' +
        (cover.abstract
          ? '<section class="cover-section"><h2>摘要</h2><p class="cover-abstract">' + esc(cover.abstract) + '</p></section>\n'
          : '') +
        (objectives
          ? '<section class="cover-section"><h2>读完本章你应该能够</h2><ul class="objectives">' + objectives + '</ul></section>\n'
          : '') +
        '<section class="cover-section"><h2>章节结构</h2><div class="page-list">' + list + '</div></section>\n' +
        '<a class="cover-cta" href="' + pageFiles[0] + '">开始阅读 →</a>\n' +
        '<footer class="footer" style="margin-top:40px"><span>' + esc(bookTitle) + '</span>' +
        '<span>EngineeringVisionStudio 导出 · v' + esc(version) + '</span></footer>\n' +
        '</div>\n' +
        '<script src="runtime/reader.js" defer></script>\n</body>\n</html>\n'
      );
    }

    files.push({ path: 'index.html', kind: 'text', content: coverHtml() });
    pages.forEach(function (page, i) {
      files.push({ path: pageFiles[i], kind: 'text', content: pageHtml(page, i) });
    });

    if (options.readerCss) files.push({ path: 'runtime/reader.css', kind: 'text', content: options.readerCss });
    if (options.readerJs) files.push({ path: 'runtime/reader.js', kind: 'text', content: options.readerJs });

    files.push({
      path: '打开说明.txt',
      kind: 'text',
      content:
        bookTitle + '\n' +
        '====================\n\n' +
        '1. 双击 index.html 即可开始阅读，不需要安装任何软件或启动服务器。\n' +
        '2. 请保持整个文件夹结构不变：交互实验在 component-library/ 目录，图片在 assets/ 目录。\n' +
        '3. 如果交互实验区域空白，请确认浏览器未禁用 JavaScript，并检查 component-library/ 是否完整。\n' +
        '4. 本页面由 EngineeringVisionStudio v' + (options.version || '0.1.0') + ' 导出，编辑请回到编辑器修改项目后重新导出。\n\n' +
        '页面清单：\n' +
        pages.map(function (p, i) { return '  ' + pad2(i + 1) + '. ' + p.title + '\n'; }).join(''),
    });

    return { files: files, warnings: warnings };
  }

  return { buildSite: buildSite, slugify: slugify, pageFile: pageFile };
});
