/**
 * store.js — 项目状态、页面/内容块操作、撤销重做与本地持久化。
 *
 * 项目是唯一数据源（D-03）：所有编辑都改这里的 JSON，画布与属性面板只是它的视图。
 */
(function () {
  'use strict';

  var U = window.EVSUtil;
  var STORAGE_KEY = 'evs.studio.v1';
  var MAX_HISTORY = 80;

  var listeners = {};

  function emit(event, payload) {
    (listeners[event] || []).forEach(function (fn) {
      try {
        fn(payload);
      } catch (err) {
        console.error('事件处理错误', event, err);
      }
    });
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function emptyProject() {
    return {
      schemaVersion: '0.2',
      id: 'project-' + Date.now().toString(36),
      meta: {
        title: '未命名教材',
        subtitle: '',
        chapterLabel: '',
        author: '',
        version: '0.1.0',
        created: U.today(),
        updated: U.today(),
        subject: '工程视觉',
        cover: { title: '未命名教材', subtitle: '', hero: 'assets/img/hero-site.svg', abstract: '', objectives: [] },
      },
      theme: { id: 'engineering-reader' },
      pages: [
        {
          id: 'p-01',
          title: '第一页',
          slug: 'page-1',
          summary: '',
          blocks: [
            { id: 'b-welcome', type: 'heading', level: 2, text: '开始编写这一页' },
            { id: 'b-intro', type: 'paragraph', text: '从左侧拖入内容块，或在右侧属性面板修改文字。' },
          ],
        },
      ],
      assets: [],
      components: [],
    };
  }

  function normalize(project) {
    if (!project || typeof project !== 'object') throw new Error('项目数据不是有效的 JSON 对象');
    var p = U.clone(project);
    p.schemaVersion = p.schemaVersion || '0.2';
    p.id = p.id || 'project-' + Date.now().toString(36);
    p.meta = p.meta || {};
    p.meta.title = p.meta.title || '未命名教材';
    p.meta.version = p.meta.version || '0.1.0';
    p.meta.updated = p.meta.updated || U.today();
    p.meta.cover = p.meta.cover || {};
    p.theme = p.theme || { id: 'engineering-reader' };
    p.assets = p.assets || [];
    p.pages = (p.pages || []).map(function (page, i) {
      var out = page || {};
      out.id = out.id || 'p-' + pad2(i + 1) + '-' + Math.random().toString(36).slice(2, 6);
      out.title = out.title || '第 ' + (i + 1) + ' 页';
      out.slug = out.slug || 'page-' + (i + 1);
      out.summary = out.summary || '';
      out.blocks = out.blocks || [];
      out.blocks.forEach(function (b, bi) {
        b.id = b.id || 'b-' + (bi + 1) + '-' + Math.random().toString(36).slice(2, 6);
        if (b.type === 'component' && !b.instanceId) {
          b.instanceId = 'i-' + Math.random().toString(36).slice(2, 8);
        }
      });
      return out;
    });
    if (!p.pages.length) p.pages = emptyProject().pages;
    return p;
  }

  /** 把散落在内容块里的组件实例汇总成项目级清单（M2/M3 要求项目数据可追溯） */
  function indexComponents(project) {
    var list = [];
    (project.pages || []).forEach(function (page) {
      (page.blocks || []).forEach(function (b) {
        if (b.type !== 'component') return;
        var comp = window.EVSData.componentsById[b.componentId];
        list.push({
          instanceId: b.instanceId,
          componentId: b.componentId,
          componentVersion: comp ? comp.version : 'unknown',
          pageId: page.id,
          params: U.clone(b.params || {}),
          size: { h: b.height || (comp && comp.defaultSize ? comp.defaultSize.h : 620) },
        });
      });
    });
    return list;
  }

  var Store = {
    project: null,
    pageIndex: 0,
    selection: null,
    dirty: false,
    past: [],
    future: [],
    lastKey: null,
    lastTime: 0,

    on: function (event, fn) {
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(fn);
      return function () {
        listeners[event] = listeners[event].filter(function (f) {
          return f !== fn;
        });
      };
    },

    emit: emit,

    init: function (project) {
      this.project = normalize(project);
      this.pageIndex = 0;
      this.selection = null;
      this.past = [];
      this.future = [];
      this.dirty = false;
      this.lastKey = null;
      emit('change', { reason: 'init' });
      emit('selection', null);
    },

    emptyProject: emptyProject,

    getPage: function () {
      if (!this.project) return null;
      if (this.pageIndex >= this.project.pages.length) this.pageIndex = this.project.pages.length - 1;
      if (this.pageIndex < 0) this.pageIndex = 0;
      return this.project.pages[this.pageIndex];
    },

    getPageIndexById: function (pageId) {
      return (this.project.pages || []).findIndex(function (p) {
        return p.id === pageId;
      });
    },

    getBlock: function (blockId, page) {
      var target = page || this.getPage();
      if (!target) return null;
      return (target.blocks || []).find(function (b) {
        return b.id === blockId;
      }) || null;
    },

    getSelectedBlock: function () {
      if (!this.selection) return null;
      return this.getBlock(this.selection);
    },

    selectBlock: function (blockId) {
      this.selection = blockId || null;
      emit('selection', blockId || null);
    },

    setPage: function (index) {
      if (index < 0 || index >= this.project.pages.length) return;
      this.pageIndex = index;
      this.selection = null;
      emit('change', { reason: 'page' });
      emit('selection', null);
    },

    snapshot: function () {
      return {
        project: U.clone(this.project),
        pageIndex: this.pageIndex,
        selection: this.selection,
      };
    },

    commit: function (mutator, options) {
      options = options || {};
      var snapshot = this.snapshot();
      var apply = function () {
        mutator(this.project);
        this.project.meta.updated = U.today();
        this.dirty = true;
      }.bind(this);

      var coalesce = options.key && options.key === this.lastKey && Date.now() - this.lastTime < 900;
      if (!coalesce) {
        this.past.push(snapshot);
        if (this.past.length > MAX_HISTORY) this.past.shift();
        this.future = [];
      }
      this.lastKey = options.key || null;
      this.lastTime = Date.now();

      apply();
      emit('change', { reason: options.reason || 'commit', silent: !!options.silent, key: options.key || null });
      if (options.select !== undefined) {
        this.selection = options.select;
        emit('selection', this.selection);
      }
    },

    undo: function () {
      if (!this.past.length) return false;
      var current = this.snapshot();
      var prev = this.past.pop();
      this.future.push(current);
      this.project = prev.project;
      this.pageIndex = Math.min(prev.pageIndex, this.project.pages.length - 1);
      this.selection = prev.selection;
      this.dirty = true;
      emit('change', { reason: 'undo' });
      emit('selection', this.selection);
      return true;
    },

    redo: function () {
      if (!this.future.length) return false;
      var current = this.snapshot();
      var next = this.future.pop();
      this.past.push(current);
      this.project = next.project;
      this.pageIndex = Math.min(next.pageIndex, this.project.pages.length - 1);
      this.selection = next.selection;
      this.dirty = true;
      emit('change', { reason: 'redo' });
      emit('selection', this.selection);
      return true;
    },

    canUndo: function () {
      return this.past.length > 0;
    },
    canRedo: function () {
      return this.future.length > 0;
    },

    /* ------------------------------------------------------ 内容块操作 */
    addBlock: function (block, index) {
      var page = this.getPage();
      var self = this;
      this.commit(
        function () {
          var at = typeof index === 'number' ? index : page.blocks.length;
          page.blocks.splice(Math.max(0, Math.min(at, page.blocks.length)), 0, block);
        },
        { reason: 'add-block', select: block.id },
      );
      return block.id;
    },

    updateBlock: function (blockId, patch, options) {
      var page = this.getPage();
      this.commit(
        function () {
          var block = page.blocks.find(function (b) {
            return b.id === blockId;
          });
          if (!block) return;
          Object.keys(patch).forEach(function (k) {
            block[k] = patch[k];
          });
        },
        Object.assign({ reason: 'update-block' }, options || {}),
      );
    },

    removeBlock: function (blockId) {
      var page = this.getPage();
      this.commit(
        function () {
          page.blocks = page.blocks.filter(function (b) {
            return b.id !== blockId;
          });
        },
        { reason: 'remove-block', select: null },
      );
    },

    moveBlock: function (blockId, delta) {
      var page = this.getPage();
      this.commit(
        function () {
          var i = page.blocks.findIndex(function (b) {
            return b.id === blockId;
          });
          var j = i + delta;
          if (i < 0 || j < 0 || j >= page.blocks.length) return;
          var moved = page.blocks.splice(i, 1)[0];
          page.blocks.splice(j, 0, moved);
        },
        { reason: 'move-block' },
      );
    },

    duplicateBlock: function (blockId) {
      var page = this.getPage();
      var newId = null;
      this.commit(
        function () {
          var i = page.blocks.findIndex(function (b) {
            return b.id === blockId;
          });
          if (i < 0) return;
          var copy = U.clone(page.blocks[i]);
          copy.id = 'b-' + Math.random().toString(36).slice(2, 9);
          if (copy.instanceId) copy.instanceId = 'i-' + Math.random().toString(36).slice(2, 8);
          page.blocks.splice(i + 1, 0, copy);
          newId = copy.id;
        },
        { reason: 'duplicate-block' },
      );
      if (newId) {
        this.selection = newId;
        emit('selection', newId);
      }
    },

    /* ------------------------------------------------------ 页面操作 */
    addPage: function () {
      var p = this.project;
      var index = this.pageIndex + 1;
      var page = {
        id: 'p-' + Date.now().toString(36),
        title: '新页面',
        slug: 'page-' + (p.pages.length + 1),
        summary: '',
        blocks: [{ id: 'b-' + Date.now().toString(36), type: 'heading', level: 2, text: '新页面' }],
      };
      this.commit(
        function () {
          p.pages.splice(index, 0, page);
        },
        { reason: 'add-page' },
      );
      this.pageIndex = index;
      this.selection = null;
      emit('change', { reason: 'add-page' });
      return page;
    },

    duplicatePage: function (index) {
      var p = this.project;
      var src = p.pages[index];
      if (!src) return;
      var copy = U.clone(src);
      copy.id = 'p-' + Date.now().toString(36);
      copy.title = src.title + '（副本）';
      copy.slug = src.slug + '-copy';
      copy.blocks = copy.blocks.map(function (b) {
        b.id = 'b-' + Math.random().toString(36).slice(2, 9);
        if (b.type === 'component') b.instanceId = 'i-' + Math.random().toString(36).slice(2, 8);
        return b;
      });
      this.commit(
        function () {
          p.pages.splice(index + 1, 0, copy);
        },
        { reason: 'duplicate-page' },
      );
      this.pageIndex = index + 1;
      this.selection = null;
      emit('change', { reason: 'duplicate-page' });
    },

    removePage: function (index) {
      var p = this.project;
      if (p.pages.length <= 1) return false;
      this.commit(
        function () {
          p.pages.splice(index, 1);
        },
        { reason: 'remove-page' },
      );
      this.pageIndex = Math.max(0, Math.min(index, p.pages.length - 1));
      this.selection = null;
      emit('change', { reason: 'remove-page' });
      return true;
    },

    movePage: function (index, delta) {
      var p = this.project;
      var j = index + delta;
      if (j < 0 || j >= p.pages.length) return;
      this.commit(
        function () {
          var moved = p.pages.splice(index, 1)[0];
          p.pages.splice(j, 0, moved);
        },
        { reason: 'move-page' },
      );
      this.pageIndex = j;
      this.selection = null;
      emit('change', { reason: 'move-page' });
    },

    updatePage: function (patch, options) {
      var page = this.getPage();
      this.commit(
        function () {
          Object.keys(patch).forEach(function (k) {
            page[k] = patch[k];
          });
        },
        Object.assign({ reason: 'update-page' }, options || {}),
      );
    },

    updateMeta: function (patch, options) {
      var meta = this.project.meta;
      this.commit(
        function () {
          Object.keys(patch).forEach(function (k) {
            if (k === 'cover') meta.cover = Object.assign({}, meta.cover, patch.cover);
            else meta[k] = patch[k];
          });
        },
        Object.assign({ reason: 'update-meta' }, options || {}),
      );
    },

    /* ------------------------------------------------------ 持久化 */
    storageAll: function () {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
      } catch (err) {
        return {};
      }
    },

    listLocal: function () {
      var all = this.storageAll();
      var projects = all.projects || {};
      return Object.keys(projects)
        .map(function (id) {
          var entry = projects[id] || {};
          return {
            id: id,
            title: (entry.project && entry.project.meta && entry.project.meta.title) || id,
            savedAt: entry.savedAt || '',
            pages: entry.project && entry.project.pages ? entry.project.pages.length : 0,
          };
        })
        .sort(function (a, b) {
          return String(b.savedAt).localeCompare(String(a.savedAt));
        });
    },

    saveLocal: function () {
      var data = this.exportJson();
      var all = this.storageAll();
      all.projects = all.projects || {};
      all.projects[data.id] = { project: data, savedAt: new Date().toISOString() };
      all.last = data.id;
      var serialized = JSON.stringify(all);
      try {
        localStorage.setItem(STORAGE_KEY, serialized);
      } catch (err) {
        // 超出 localStorage 容量时，保留其它项目，仅提示
        emit('storage-error', { message: '浏览器本地存储已满（约 5MB），请导出项目 JSON 备份，或删除旧项目。' });
        throw err;
      }
      this.dirty = false;
      emit('saved', { id: data.id, bytes: serialized.length });
      return data.id;
    },

    loadLocal: function (id) {
      var all = this.storageAll();
      var entry = all.projects && all.projects[id];
      if (!entry) throw new Error('找不到保存的项目：' + id);
      this.init(entry.project);
      emit('change', { reason: 'load' });
      return this.project;
    },

    lastLocalId: function () {
      return this.storageAll().last || null;
    },

    removeLocal: function (id) {
      var all = this.storageAll();
      if (all.projects) delete all.projects[id];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
      emit('storage-changed', null);
    },

    exportJson: function () {
      var data = U.clone(this.project);
      data.components = indexComponents(this.project);
      return data;
    },

    importJson: function (text) {
      var parsed = JSON.parse(text);
      this.init(parsed);
      return this.project;
    },

    hasSample: function () {
      return !!(window.EVS_SAMPLE_PROJECT && window.EVS_SAMPLE_PROJECT.pages);
    },

    loadSample: function () {
      if (window.EVS_SAMPLE_PROJECT) {
        this.init(window.EVS_SAMPLE_PROJECT);
        return this.project;
      }
      this.init(emptyProject());
      return this.project;
    },

    indexComponents: function () {
      return indexComponents(this.project);
    },
  };

  window.EVSStore = Store;
})();
