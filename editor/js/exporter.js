/**
 * exporter.js — 浏览器端发布：把项目打包成可独立浏览的静态网页（zip 下载）+ 学生视角预览。
 *
 * 站点内容由 runtime/site-builder.js 生成（与命令行导出同一份代码），
 * 这里只负责取素材、打 zip、以及单页预览。
 */
(function () {
  'use strict';

  var U = window.EVSUtil;
  var Store = window.EVSStore;
  var Data = window.EVSData;

  var VERSION = '0.1.0';

  /* ------------------------------------------------------------- ZIP 写入 */
  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function encoder(str) {
    return new TextEncoder().encode(str);
  }

  function zipStore(entries) {
    // entries: [{ path, bytes }]
    var chunks = [];
    var central = [];
    var offset = 0;
    var now = new Date();
    var dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2)) & 0xffff;
    var dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;

    entries.forEach(function (entry) {
      var nameBytes = encoder(entry.path);
      var data = entry.bytes;
      var crc = crc32(data);

      var local = new Uint8Array(30 + nameBytes.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8 文件名
      lv.setUint16(8, 0, true); // store
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      chunks.push(local, data);

      var cd = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);

      offset += local.length + data.length;
    });

    var centralSize = central.reduce(function (sum, c) {
      return sum + c.length;
    }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob(chunks.concat(central, [end]), { type: 'application/zip' });
  }

  function base64ToBytes(base64) {
    var binary = atob(base64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  /* ------------------------------------------------------------- 资源收集 */
  function collectAssetPaths(project) {
    var set = {};
    function add(src) {
      if (!src || typeof src !== 'string') return;
      if (/^(data:|https?:|blob:|asset:|#)/.test(src)) return;
      if (src.indexOf('assets/') !== 0) return;
      set[src.replace(/^\.\//, '')] = true;
    }
    (project.pages || []).forEach(function (page) {
      (page.blocks || []).forEach(function (b) {
        add(b.src);
        add(b.poster);
        add(b.image);
        (b.items || []).forEach(function (it) {
          add(it && it.src);
        });
      });
    });
    var cover = (project.meta && project.meta.cover) || {};
    add(cover.hero);
    return Object.keys(set);
  }

  function componentFiles() {
    var set = {};
    Data.components.forEach(function (c) {
      (c.files || []).forEach(function (f) {
        set['component-library/' + f] = true;
      });
    });
    return Object.keys(set);
  }

  async function fetchBytes(path) {
    var res = await fetch('../' + path);
    if (!res.ok) throw new Error('读取失败（' + res.status + '）：' + path);
    return new Uint8Array(await res.arrayBuffer());
  }

  async function fetchText(path) {
    var res = await fetch('../' + path);
    if (!res.ok) throw new Error('读取失败（' + res.status + '）：' + path);
    return await res.text();
  }

  /* ------------------------------------------------------------- 构建 */
  async function buildFiles() {
    var project = Store.exportJson();
    var readerCss = await fetchText('runtime/reader.css');
    var readerJs = await fetchText('runtime/reader.js');

    var site = window.EVSSite.buildSite(project, {
      components: Data.componentsById,
      renderer: window.EVSBlocks,
      readerCss: readerCss,
      readerJs: readerJs,
      version: VERSION,
    });

    var entries = site.files.map(function (f) {
      return {
        path: f.path,
        bytes: f.kind === 'base64' ? base64ToBytes(f.content) : encoder(f.content),
      };
    });

    var warnings = site.warnings.slice();
    var tasks = collectAssetPaths(project)
      .concat(componentFiles())
      .map(async function (path) {
        try {
          entries.push({ path: path, bytes: await fetchBytes(path) });
        } catch (err) {
          warnings.push(err.message);
        }
      });
    await Promise.all(tasks);

    return { entries: entries, warnings: warnings, project: project };
  }

  /* ------------------------------------------------------------- 对外 API */
  var Exporter = {
    /** 生成并下载静态站点 zip */
    exportZip: async function () {
      var result = await buildFiles();
      var blob = zipStore(result.entries);
      var name = (result.project.id || 'textbook') + '-static-site.zip';
      U.download(name, blob);
      return {
        name: name,
        count: result.entries.length,
        bytes: blob.size,
        warnings: result.warnings,
      };
    },

    /** 单页预览：与发布页使用同一份 reader.css 与渲染内核 */
    previewHtml: async function (page) {
      var readerCss = await fetchText('runtime/reader.css');
      var ctx = {
        mode: 'reader',
        base: '../',
        componentBase: '../component-library/',
        components: Data.componentsById,
      };
      var blocks = window.EVSBlocks.renderBlocks(page.blocks || [], ctx);
      var project = Store.project;
      var meta = project.meta || {};
      var index = Store.pageIndex;
      return (
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<style>' + readerCss + '</style></head><body id="top">' +
        '<main class="article" style="padding-top:40px">' +
        '<p class="eyebrow">' + U.escape(meta.chapterLabel || meta.title || '') + ' · 第 ' + (index + 1) + ' 节</p>' +
        '<header class="article-header"><h1>' + U.escape(page.title) + '</h1>' +
        (page.summary ? '<p class="lede">' + U.escape(page.summary) + '</p>' : '') + '</header>' +
        blocks +
        '</main><script src="../runtime/reader.js"><\/script></body></html>'
      );
    },
  };

  window.EVSExporter = Exporter;
})();
