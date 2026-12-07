/**
 * app.js — 编辑器外壳：初始化、顶栏动作、设备预览、保存/打开、键盘快捷键。
 */
(function () {
  'use strict';

  var U = window.EVSUtil;
  var Store = window.EVSStore;
  var Data = window.EVSData;
  var Canvas = window.EVSCanvas;
  var Inspector = window.EVSInspector;
  var Panels = window.EVSPanels;
  var Exporter = window.EVSExporter;

  var els = {};
  var device = 'desktop';
  var previewDevice = 'desktop';
  var saveTimer = null;
  var toastTimer = null;
  var exporting = false;

  function $(id) {
    return document.getElementById(id);
  }

  /* ------------------------------------------------------------- 渲染 */
  function renderAll() {
    Panels.renderPages();
    Canvas.render();
    Inspector.render();
    syncPageTitle();
    syncHistoryButtons();
    syncDirty();
    updateStatus();
  }

  function syncPageTitle() {
    var page = Store.getPage();
    if (!page || !els.pageTitle) return;
    if (document.activeElement !== els.pageTitle) els.pageTitle.value = page.title;
    els.deviceUrl.textContent = '/ 第' + (Store.pageIndex + 1) + '页 · ' + page.title;
  }

  function syncHistoryButtons() {
    els.undo.disabled = !Store.canUndo();
    els.redo.disabled = !Store.canRedo();
  }

  function syncDirty() {
    els.dirtyFlag.hidden = !Store.dirty;
  }

  function updateStatus(message) {
    if (message) els.statusText.textContent = message;
    else {
      var page = Store.getPage();
      var count = page ? (page.blocks || []).length : 0;
      els.statusText.textContent =
        '第 ' + (Store.pageIndex + 1) + ' / ' + Store.project.pages.length + ' 页 · 本页 ' + count + ' 个内容块 · ' +
        '共 ' + Store.project.pages.length + ' 页已就绪';
    }
    syncDirty();
  }

  function toast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    els.toast.setAttribute('data-show', 'true');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.setAttribute('data-show', 'false');
      setTimeout(function () {
        els.toast.hidden = true;
      }, 220);
    }, 2600);
  }

  /* ------------------------------------------------------------- 自动保存 */
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      if (!Store.dirty) return;
      try {
        Store.saveLocal();
      } catch (err) {
        /* 容量不足等错误已经在 store 里提示 */
      }
    }, 1400);
  }

  /* ------------------------------------------------------------- 顶栏 */
  function bindToolbar() {
    els.undo.addEventListener('click', function () {
      Store.undo();
    });
    els.redo.addEventListener('click', function () {
      Store.redo();
    });
    els.save.addEventListener('click', function () {
      try {
        Store.saveLocal();
        toast('已保存到浏览器本地（' + U.nowTime() + '）');
        updateStatus('已保存 · ' + U.nowTime());
      } catch (err) {
        toast('保存失败：浏览器本地存储不可用');
      }
    });
    els.open.addEventListener('click', openProjectModal);
    els.previewBtn.addEventListener('click', openPreview);
    els.export.addEventListener('click', doExport);

    els.pageTitle.addEventListener('input', function () {
      Store.updatePage({ title: els.pageTitle.value }, { key: 'page-title', reason: 'page-title' });
    });

    document.getElementById('btn-page-settings').addEventListener('click', function () {
      Store.selectBlock(null);
      Inspector.render();
    });

    document.querySelectorAll('[data-device]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setDevice(btn.getAttribute('data-device'));
      });
    });

    document.getElementById('btn-close-preview').addEventListener('click', closePreview);
    document.querySelectorAll('[data-preview-device]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setPreviewDevice(btn.getAttribute('data-preview-device'));
      });
    });

    els.modal.addEventListener('click', function (event) {
      if (event.target.closest('[data-modal-close]')) closeModal();
    });
  }

  function setDevice(next) {
    device = next;
    els.deviceFrame.setAttribute('data-device', next);
    document.querySelectorAll('.topbar-center [data-device]').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-device') === next);
    });
    syncCanvasBleed();
    try {
      localStorage.setItem('evs.device', next);
    } catch (err) {
      /* 忽略 */
    }
    updateStatus('预览宽度：' + (next === 'desktop' ? '桌面 1120px' : next === 'tablet' ? '平板 820px' : '手机 390px'));
  }

  /** 画布里的通栏图按设备框宽度计算，避免在窄画布上被裁掉两侧 */
  function syncCanvasBleed() {
    if (!els.deviceFrame) return;
    var width = els.deviceFrame.clientWidth;
    els.deviceFrame.style.setProperty('--canvas-bleed', Math.max(240, width - 32) + 'px');
  }

  function setPreviewDevice(next) {
    previewDevice = next;
    els.previewFrame.setAttribute('data-device', next);
    document.querySelectorAll('[data-preview-device]').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-preview-device') === next);
    });
  }

  /* ------------------------------------------------------------- 预览 */
  async function openPreview() {
    els.preview.hidden = false;
    setPreviewDevice(previewDevice);
    try {
      var html = await Exporter.previewHtml(Store.getPage());
      els.previewFrame.srcdoc = html;
    } catch (err) {
      els.previewFrame.srcdoc =
        '<div style="font-family:sans-serif;padding:40px;color:#b23a2c">预览失败：' +
        U.escape(err.message) +
        '<br><br>如果是用 file:// 打开的编辑器，请改用 <code>node tools/serve.mjs</code> 启动本地服务后访问 http://127.0.0.1:4173/editor/ 。</div>';
    }
  }

  function closePreview() {
    els.preview.hidden = true;
    els.previewFrame.srcdoc = '';
  }

  /* ------------------------------------------------------------- 导出 */
  async function doExport() {
    if (exporting) return;
    exporting = true;
    els.export.disabled = true;
    els.export.textContent = '打包中…';
    updateStatus('正在生成静态网页…');
    try {
      var result = await Exporter.exportZip();
      var warnings = result.warnings || [];
      toast('已导出 ' + result.name + '（' + result.count + ' 个文件）');
      updateStatus('导出完成 · ' + result.count + ' 个文件 · ' + Math.round(result.bytes / 1024) + ' KB');
      if (warnings.length) {
        openModal(
          '导出完成，但有 ' + warnings.length + ' 条提示',
          '<div class="export-report"><p>网页已生成并开始下载。以下文件未能打包，请在发布前处理：</p><ul>' +
            warnings.map(function (w) { return '<li class="export-warn">' + U.escape(w) + '</li>'; }).join('') +
            '</ul></div>',
          '<button class="btn" data-modal-close>知道了</button>',
        );
      }
    } catch (err) {
      openModal(
        '导出失败',
        '<div class="export-report"><p>' + U.escape(err.message) + '</p>' +
          '<p>常见原因：</p><ul>' +
          '<li>用 file:// 直接打开了编辑器，浏览器禁止读取本地文件。请运行 <code>node tools/serve.mjs</code> 后访问 <code>http://127.0.0.1:4173/editor/</code>。</li>' +
          '<li>素材或组件文件缺失，检查 <code>assets/</code> 与 <code>component-library/</code>。</li>' +
          '</ul></div>',
        '<button class="btn" data-modal-close>关闭</button>',
      );
    } finally {
      exporting = false;
      els.export.disabled = false;
      els.export.textContent = '导出网页';
    }
  }

  /* ------------------------------------------------------------- 模态框与项目 */
  function openModal(title, bodyHtml, footHtml) {
    els.modalTitle.textContent = title;
    els.modalBody.innerHTML = bodyHtml;
    els.modalFoot.innerHTML = footHtml || '<button class="btn" data-modal-close>关闭</button>';
    els.modal.hidden = false;
  }

  function closeModal() {
    els.modal.hidden = true;
    els.modalBody.innerHTML = '';
  }

  function openProjectModal() {
    var local = Store.listLocal();
    var rows = local
      .map(function (p) {
        return (
          '<button class="project-card" data-open-id="' + U.escape(p.id) + '">' +
          '<span><strong>' + U.escape(p.title) + '</strong><small>' + p.pages + ' 个页面 · 保存于 ' + U.escape(String(p.savedAt).replace('T', ' ').slice(0, 19)) + '</small></span>' +
          '<span class="meta">' + U.escape(p.id) + '</span>' +
          '</button>'
        );
      })
      .join('');
    var body =
      '<div class="insp-section"><h3>浏览器本地保存的项目</h3><div class="project-grid">' +
      (rows || '<p class="insp-empty">还没有保存过项目。</p>') +
      '</div></div>' +
      '<div class="insp-section"><h3>其它方式</h3><div class="insp-actions">' +
      '<button class="mini-btn" id="open-sample">打开示例《第0章》</button>' +
      '<button class="mini-btn" id="open-file">从本地 JSON 导入</button>' +
      '<button class="mini-btn" id="new-blank">新建空白教材</button>' +
      '<button class="mini-btn" id="download-json">下载当前项目 JSON</button>' +
      '</div><input type="file" id="project-file" accept="application/json,.json" hidden></div>';
    openModal('打开 / 新建项目', body, '<button class="btn" data-modal-close>关闭</button>');

    els.modalBody.querySelectorAll('[data-open-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        try {
          Store.loadLocal(btn.getAttribute('data-open-id'));
          closeModal();
          renderAll();
          toast('已打开项目');
        } catch (err) {
          toast('打开失败：' + err.message);
        }
      });
    });

    var sampleBtn = els.modalBody.querySelector('#open-sample');
    if (sampleBtn) {
      sampleBtn.addEventListener('click', function () {
        Store.loadSample();
        closeModal();
        renderAll();
        toast('已打开示例《第0章 工程视觉绪论》');
      });
    }

    var newBtn = els.modalBody.querySelector('#new-blank');
    if (newBtn) {
      newBtn.addEventListener('click', function () {
        Store.init(Store.emptyProject());
        closeModal();
        renderAll();
        toast('已新建空白教材');
      });
    }

    var fileBtn = els.modalBody.querySelector('#open-file');
    var fileInput = els.modalBody.querySelector('#project-file');
    if (fileBtn && fileInput) {
      fileBtn.addEventListener('click', function () {
        fileInput.click();
      });
      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            Store.importJson(String(reader.result));
            closeModal();
            renderAll();
            toast('已导入项目：' + Store.project.meta.title);
          } catch (err) {
            toast('导入失败：' + err.message);
          }
        };
        reader.readAsText(file);
      });
    }

    var downloadBtn = els.modalBody.querySelector('#download-json');
    if (downloadBtn) {
      downloadBtn.addEventListener('click', function () {
        var json = JSON.stringify(Store.exportJson(), null, 2);
        U.download(Store.project.id + '.json', new Blob([json], { type: 'application/json' }));
        toast('已下载项目 JSON（结构化数据，不是发布网页）');
      });
    }
  }

  /* ------------------------------------------------------------- 事件 */
  function bindStoreEvents() {
    Store.on('change', function (event) {
      var reason = event && event.reason;
      if (event && event.silent) {
        // 属性面板里的实时参数：只更新状态，不重建画布（避免 iframe 频繁重载）
        syncDirty();
        updateStatus();
        scheduleSave();
        return;
      }
      Panels.renderPages();
      Canvas.render();
      syncPageTitle();
      if (reason !== 'inspector' && reason !== 'page-title') Inspector.render();
      syncHistoryButtons();
      updateStatus();
      scheduleSave();
    });

    Store.on('selection', function () {
      Canvas.markSelected(Store.selection);
      Inspector.render();
      var block = Store.getSelectedBlock();
      updateStatus(block ? '已选中内容块：' + block.type : '');
    });

    Store.on('saved', function () {
      syncDirty();
      syncHistoryButtons();
    });

    Store.on('storage-error', function (event) {
      toast(event && event.message ? event.message : '本地存储写入失败');
    });

    Store.on('storage-changed', function () {
      /* 项目管理列表变化时无需额外动作 */
    });
  }

  function bindKeyboard() {
    document.addEventListener('keydown', function (event) {
      var mod = event.ctrlKey || event.metaKey;
      var key = event.key.toLowerCase();
      var inField = /^(input|textarea|select)$/.test((document.activeElement && document.activeElement.tagName || '').toLowerCase());

      if (mod && key === 's') {
        event.preventDefault();
        try {
          Store.saveLocal();
          toast('已保存到浏览器本地');
        } catch (err) {
          toast('保存失败');
        }
        return;
      }
      if (mod && key === 'z') {
        if (inField && !event.shiftKey) return; // 让输入框自己撤销
        event.preventDefault();
        if (event.shiftKey) Store.redo();
        else Store.undo();
        return;
      }
      if (mod && key === 'y') {
        event.preventDefault();
        Store.redo();
        return;
      }
      if (key === 'escape') {
        if (!els.preview.hidden) {
          closePreview();
          return;
        }
        if (!els.modal.hidden) {
          closeModal();
          return;
        }
        Store.selectBlock(null);
      }
    });
  }

  /* ------------------------------------------------------------- 启动 */
  function init() {
    els = {
      undo: $('btn-undo'),
      redo: $('btn-redo'),
      save: $('btn-save'),
      open: $('btn-open'),
      previewBtn: $('btn-preview'),
      export: $('btn-export'),
      pageTitle: $('page-title-input'),
      deviceFrame: $('device-frame'),
      deviceUrl: $('device-url'),
      dirtyFlag: $('dirty-flag'),
      statusText: $('status-text'),
      inspector: $('inspector'),
      modal: $('modal'),
      modalTitle: $('modal-title'),
      modalBody: $('modal-body'),
      modalFoot: $('modal-foot'),
      preview: $('preview'),
      previewFrame: $('preview-frame'),
      toast: $('toast'),
      projectName: $('project-name'),
      projectSub: $('project-sub'),
    };

    // 1) 载入项目：优先本地最近保存，其次内置示例
    var loaded = false;
    var lastId = Store.lastLocalId();
    if (lastId) {
      try {
        Store.loadLocal(lastId);
        loaded = true;
      } catch (err) {
        loaded = false;
      }
    }
    if (!loaded) {
      if (Store.hasSample()) Store.loadSample();
      else Store.init(Store.emptyProject());
    }

    // 2) 视图
    Canvas.init($('page-canvas'));
    Panels.init();
    Inspector.init(els.inspector);
    bindToolbar();
    bindKeyboard();
    bindStoreEvents();
    renderAll();
    syncCanvasBleed();
    if (window.ResizeObserver) new ResizeObserver(syncCanvasBleed).observe(els.deviceFrame);
    window.addEventListener('resize', syncCanvasBleed);

    // 3) 项目名
    els.projectName.textContent = Store.project.meta.title;
    els.projectSub.textContent = (Store.project.meta.chapterLabel || '') + ' · v' + Store.project.meta.version;

    try {
      var savedDevice = localStorage.getItem('evs.device');
      if (savedDevice === 'tablet' || savedDevice === 'phone' || savedDevice === 'desktop') setDevice(savedDevice);
    } catch (err) {
      /* 忽略 */
    }

    updateStatus('就绪 · 共 ' + Store.project.pages.length + ' 页');
    console.info(
      '[EVS] 编辑器已就绪：' + Store.project.pages.length + ' 页，' + Data.components.length + ' 个组件，' + Data.blocks.length + ' 种内容块',
    );
  }

  window.EVSApp = {
    toast: toast,
    openModal: openModal,
    closeModal: closeModal,
    renderAll: renderAll,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
