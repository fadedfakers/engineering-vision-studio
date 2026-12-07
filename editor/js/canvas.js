/**
 * canvas.js — 编辑画布：渲染当前页面、选中/行内编辑、从组件库拖放插入、组件试玩。
 *
 * 画布用的是 runtime/render-blocks.js（与导出网页同一个渲染内核），
 * 所以"编辑时看到的样子"就是"发布后的样子"。
 */
(function () {
  'use strict';

  var U = window.EVSUtil;
  var Store = window.EVSStore;
  var Data = window.EVSData;

  var canvasEl = null;
  var dropLine = null;
  var interactiveId = null;
  var activeEditEl = null;

  function readerCtx() {
    return {
      mode: 'editor',
      base: '../',
      componentBase: '../component-library/',
      components: Data.componentsById,
    };
  }

  function typeLabel(type) {
    if (type === 'component') return '交互组件';
    var def = Data.blockByType(type);
    return def ? def.label : type;
  }

  function blockTools(block) {
    var isComponent = block.type === 'component';
    var hasInlineEdit = ['heading', 'paragraph', 'quote', 'callout'].indexOf(block.type) >= 0;
    return (
      '<div class="block-tools" role="toolbar" aria-label="内容块操作">' +
      (hasInlineEdit ? '<button data-act="edit" title="编辑文字">编辑</button>' : '') +
      (isComponent ? '<button data-act="play" title="进入组件交互">试玩</button>' : '') +
      '<button data-act="up" title="上移">↑</button>' +
      '<button data-act="down" title="下移">↓</button>' +
      '<button data-act="dup" title="复制">⧉</button>' +
      '<span class="sep"></span>' +
      '<button data-act="del" class="danger" title="删除">✕</button>' +
      '</div>'
    );
  }

  function wrapBlock(block) {
    var html = window.EVSBlocks.renderBlock(block, readerCtx());
    return (
      '<div class="block-wrap" data-block-id="' + U.escape(block.id) + '" data-type="' + U.escape(block.type) + '" ' +
      'data-type-label="' + U.escape(typeLabel(block.type)) + '">' +
      blockTools(block) +
      html +
      '</div>'
    );
  }

  function renderPageHeader(page) {
    return (
      '<header class="article-header" data-page-header>' +
      '<p class="eyebrow">' + U.escape((Store.project.meta.chapterLabel || Store.project.meta.title) + ' · 第 ' + (Store.pageIndex + 1) + ' 节') + '</p>' +
      '<h1 data-page-edit="title">' + U.escape(page.title) + '</h1>' +
      '<p class="lede" data-page-edit="summary">' + (page.summary ? U.escape(page.summary) : '（在右侧「页面设置」里写一句本页导语）') + '</p>' +
      '</header>'
    );
  }

  var Canvas = {
    init: function (element) {
      canvasEl = element;
      this.bindEvents();
      window.addEventListener('message', this.onMessage.bind(this));
    },

    render: function () {
      if (!canvasEl) return;
      if (activeEditEl) this.finishInlineEdit(activeEditEl);
      var page = Store.getPage();
      if (!page) return;
      var blocksHtml = (page.blocks || []).map(wrapBlock).join('\n');
      canvasEl.innerHTML =
        renderPageHeader(page) +
        '<div class="blocks" id="block-list">' +
        blocksHtml +
        '</div>' +
        ((page.blocks || []).length
          ? ''
          : '<div class="canvas-empty"><strong>这一页还是空的</strong>从左侧拖入内容块，或直接点击内容块名称追加。</div>');

      if (Store.selection && Store.getBlock(Store.selection)) {
        var wrap = canvasEl.querySelector('.block-wrap[data-block-id="' + Store.selection + '"]');
        if (wrap) wrap.classList.add('is-selected');
      }
      if (interactiveId) {
        var interactive = canvasEl.querySelector('.block-wrap[data-block-id="' + interactiveId + '"]');
        if (interactive) interactive.classList.add('is-interactive');
      }
    },

    scrollToBlock: function (blockId) {
      var wrap = canvasEl.querySelector('.block-wrap[data-block-id="' + blockId + '"]');
      if (wrap) wrap.scrollIntoView({ block: 'center', behavior: 'smooth' });
    },

    /* ------------------------------------------------ 事件绑定 */
    bindEvents: function () {
      var self = this;

      // 热点圆点：画布里拖动即可改位置（mousedown 在 click 之前，先拦下来）
      canvasEl.addEventListener('mousedown', function (event) {
        var dot = event.target.closest('.evs-hotspot-dot');
        if (!dot) return;
        var hotspot = dot.closest('[data-hotspot]');
        var wrap = dot.closest('.block-wrap');
        if (!hotspot || !wrap) return;
        event.preventDefault();
        event.stopPropagation();
        var blockId = wrap.getAttribute('data-block-id');
        var index = Number(dot.getAttribute('data-hotspot-index'));
        var rect = hotspot.getBoundingClientRect();
        var moved = false;

        function onMove(e) {
          var x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
          var y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
          dot.style.left = x.toFixed(1) + '%';
          dot.style.top = y.toFixed(1) + '%';
          dot.dataset.hsX = x.toFixed(1);
          dot.dataset.hsY = y.toFixed(1);
          moved = true;
        }

        function onUp() {
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
          if (!moved) return;
          var x = Number(dot.dataset.hsX);
          var y = Number(dot.dataset.hsY);
          delete dot.dataset.hsX;
          delete dot.dataset.hsY;
          Store.commit(
            function (project) {
              var page = project.pages[Store.pageIndex];
              var block = page.blocks.find(function (b) {
                return b.id === blockId;
              });
              if (block && block.markers && block.markers[index]) {
                block.markers[index].x = Math.round(x * 10) / 10;
                block.markers[index].y = Math.round(y * 10) / 10;
              }
            },
            { reason: 'hotspot-move' },
          );
          self.setHint('热点位置已更新：x = ' + Math.round(x) + '%，y = ' + Math.round(y) + '%');
        }

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
      });

      canvasEl.addEventListener('click', function (event) {
        var toolBtn = event.target.closest('.block-tools button');
        var wrap = event.target.closest('.block-wrap');
        var dot = event.target.closest('.evs-hotspot-dot');
        if (dot && wrap) {
          event.preventDefault();
          if (Store.selection !== wrap.getAttribute('data-block-id')) {
            Store.selectBlock(wrap.getAttribute('data-block-id'));
          }
          self.setHint('拖动圆点调整热点位置；右侧「热点标注」可增删标注、改文字');
          return;
        }
        if (toolBtn && wrap) {
          event.stopPropagation();
          self.handleTool(toolBtn.getAttribute('data-act'), wrap.getAttribute('data-block-id'));
          return;
        }
        var pageHeader = event.target.closest('[data-page-header]');
        if (pageHeader && !event.target.closest('[contenteditable="true"]')) {
          Store.selectBlock(null);
          self.setHint('已选中页面本身：右侧可修改页面标题、地址和导语');
          return;
        }
        if (wrap) {
          var id = wrap.getAttribute('data-block-id');
          if (event.target.closest('[contenteditable="true"]')) return;
          if (Store.selection !== id) {
            Store.selectBlock(id);
            self.markSelected(id);
          }
          self.setHint('双击文字可直接编辑；工具条可上移、下移、复制、删除');
        } else {
          Store.selectBlock(null);
          self.markSelected(null);
        }
      });

      canvasEl.addEventListener('dblclick', function (event) {
        var editable = event.target.closest('[data-edit]');
        if (!editable) return;
        var wrap = editable.closest('.block-wrap');
        if (wrap) Store.selectBlock(wrap.getAttribute('data-block-id'));
        self.startInlineEdit(editable);
      });

      canvasEl.addEventListener('click', function (event) {
        var tool = event.target.closest('[data-act="edit"]');
        if (!tool) return;
        var wrap = tool.closest('.block-wrap');
        var editable = wrap && wrap.querySelector('[data-edit]');
        if (editable) self.startInlineEdit(editable);
      });

      // 页面标题 / 导语行内编辑
      canvasEl.addEventListener('focusout', function (event) {
        var el = event.target;
        if (!el.hasAttribute || !el.hasAttribute('data-page-edit')) return;
        var key = el.getAttribute('data-page-edit');
        var value = el.textContent.trim();
        var page = Store.getPage();
        if (key === 'title' && value && value !== page.title) {
          Store.updatePage({ title: value });
          var input = document.getElementById('page-title-input');
          if (input) input.value = value;
        } else if (key === 'summary' && value !== page.summary) {
          Store.updatePage({ summary: value });
        }
      });
      canvasEl.addEventListener('click', function (event) {
        var el = event.target.closest('[data-page-edit]');
        if (!el || el.getAttribute('contenteditable') === 'true') return;
        Store.selectBlock(null);
      });
      canvasEl.addEventListener('dblclick', function (event) {
        var el = event.target.closest('[data-page-edit]');
        if (!el) return;
        el.setAttribute('contenteditable', 'true');
        el.focus();
        var range = document.createRange();
        range.selectNodeContents(el);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      });
      canvasEl.addEventListener('focusout', function (event) {
        var el = event.target;
        if (el.getAttribute && el.getAttribute('data-page-edit')) el.removeAttribute('contenteditable');
      });

      // 行内编辑提交
      canvasEl.addEventListener('focusout', function (event) {
        var el = event.target;
        if (!el.getAttribute || el.getAttribute('data-edit') === null) return;
        if (!el.isContentEditable && el.getAttribute('contenteditable') !== 'true') return;
        self.finishInlineEdit(el);
      });

      canvasEl.addEventListener('keydown', function (event) {
        var el = event.target;
        if (el.getAttribute && el.getAttribute('data-edit') !== null && el.isContentEditable) {
          if (event.key === 'Escape') {
            event.preventDefault();
            self.cancelInlineEdit(el);
            return;
          }
          var isHeadingLike = el.tagName === 'H2' || el.tagName === 'H3' || el.tagName === 'H4';
          if (event.key === 'Enter' && !event.shiftKey && (isHeadingLike || event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            self.finishInlineEdit(el);
          }
        }
      });

      // 从内容块面板拖放
      var list = canvasEl;
      list.addEventListener('dragover', function (event) {
        var dt = event.dataTransfer;
        if (!dt) return;
        var types = Array.prototype.slice.call(dt.types || []);
        var isBlock = types.indexOf('application/x-evs-block') >= 0;
        var isComponent = types.indexOf('application/x-evs-component') >= 0;
        var isMove = types.indexOf('application/x-evs-move') >= 0;
        if (!isBlock && !isComponent && !isMove) return;
        event.preventDefault();
        dt.dropEffect = isMove ? 'move' : 'copy';
        self.showDropLine(self.dropIndex(event));
      });

      list.addEventListener('dragleave', function (event) {
        if (event.target === list) self.hideDropLine();
      });

      list.addEventListener('drop', function (event) {
        var dt = event.dataTransfer;
        if (!dt) return;
        var blockType = dt.getData('application/x-evs-block');
        var componentId = dt.getData('application/x-evs-component');
        var moveId = dt.getData('application/x-evs-move');
        if (!blockType && !componentId && !moveId) return;
        event.preventDefault();
        var index = self.dropIndex(event);
        self.hideDropLine();
        if (moveId) {
          Store.commit(function (project) {
            var page = project.pages[Store.pageIndex];
            var from = page.blocks.findIndex(function (b) {
              return b.id === moveId;
            });
            if (from < 0) return;
            var moved = page.blocks.splice(from, 1)[0];
            var to = index > from ? index - 1 : index;
            page.blocks.splice(to, 0, moved);
          }, { reason: 'reorder-block' });
          return;
        }
        var block = componentId ? Data.makeComponentBlock(componentId) : Data.makeBlock(blockType);
        if (!block) return;
        Store.addBlock(block, index);
        self.scrollToBlock(block.id);
        self.setHint('已插入「' + typeLabel(block.type) + '」，在右侧属性面板修改内容');
      });
    },

    handleTool: function (act, blockId) {
      var self = this;
      if (act === 'up') Store.moveBlock(blockId, -1);
      else if (act === 'down') Store.moveBlock(blockId, 1);
      else if (act === 'dup') Store.duplicateBlock(blockId);
      else if (act === 'del') {
        Store.removeBlock(blockId);
        self.setHint('已删除内容块，可按 Ctrl+Z 撤销');
      } else if (act === 'play') {
        interactiveId = interactiveId === blockId ? null : blockId;
        var wrap = canvasEl.querySelector('.block-wrap[data-block-id="' + blockId + '"]');
        if (wrap) wrap.classList.toggle('is-interactive', interactiveId === blockId);
        self.setHint(interactiveId ? '组件已解锁：可以直接在画布里操作，再次点「试玩」锁定' : '组件已锁定：点「试玩」重新进入交互');
      } else if (act === 'edit') {
        var wrap2 = canvasEl.querySelector('.block-wrap[data-block-id="' + blockId + '"]');
        var editable = wrap2 && wrap2.querySelector('[data-edit]');
        if (editable) self.startInlineEdit(editable);
      }
    },

    markSelected: function (blockId) {
      U.$$('.block-wrap', canvasEl).forEach(function (w) {
        w.classList.toggle('is-selected', w.getAttribute('data-block-id') === blockId);
      });
    },

    /* ------------------------------------------------ 行内编辑 */
    startInlineEdit: function (el) {
      if (el.isContentEditable) return;
      var self = this;
      var wrap = el.closest('.block-wrap');
      el.dataset.original = el.innerHTML;
      el.dataset.editing = '1';
      el.setAttribute('contenteditable', 'true');
      if (wrap) wrap.classList.add('is-editing');
      activeEditEl = el;
      el.focus();
      var range = document.createRange();
      range.selectNodeContents(el);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      this.setHint('正在编辑文字：Ctrl+Enter 或点击空白处完成；Esc 取消本段修改');
      if (!this._docEditBound) {
        // 焦点事件在部分环境下不可靠，这里再用 document 级点击兜底提交
        document.addEventListener(
          'mousedown',
          function (event) {
            if (!activeEditEl) return;
            if (event.target === activeEditEl || (activeEditEl.contains && activeEditEl.contains(event.target))) return;
            self.finishInlineEdit(activeEditEl);
          },
          true,
        );
        this._docEditBound = true;
      }
    },

    finishInlineEdit: function (el) {
      if (!el || el.dataset.editing !== '1') return;
      var wrap = el.closest('.block-wrap');
      var blockId = wrap && wrap.getAttribute('data-block-id');
      var markup = U.htmlToMarkup(el.innerHTML);
      el.removeAttribute('contenteditable');
      delete el.dataset.editing;
      if (activeEditEl === el) activeEditEl = null;
      if (wrap) wrap.classList.remove('is-editing');
      if (!blockId) return;
      var block = Store.getBlock(blockId);
      if (!block) return;
      var key = this.editableKey(block, el);
      if (!key) return;
      if ((block[key] || '') !== markup) {
        var self = this;
        Store.updateBlock(
          blockId,
          (function () {
            var patch = {};
            patch[key] = markup;
            return patch;
          })(),
          { reason: 'inline-edit', key: 'inline:' + blockId + ':' + key },
        );
        self.setHint('文字已更新（可 Ctrl+Z 撤销）');
      } else {
        this.render();
      }
    },

    cancelInlineEdit: function (el) {
      if (!el || el.dataset.editing !== '1') return;
      el.innerHTML = el.dataset.original || '';
      el.removeAttribute('contenteditable');
      delete el.dataset.editing;
      if (activeEditEl === el) activeEditEl = null;
      var wrap = el.closest('.block-wrap');
      if (wrap) wrap.classList.remove('is-editing');
      this.render();
      this.setHint('已取消本段修改');
    },

    editableKey: function (block, el) {
      if (block.type === 'heading' || block.type === 'paragraph' || block.type === 'quote') return 'text';
      if (block.type === 'callout') return 'text';
      return null;
    },

    /* ------------------------------------------------ 拖放指示 */
    showDropLine: function (index) {
      if (!dropLine) {
        dropLine = document.createElement('div');
        dropLine.className = 'drop-line';
      }
      var list = canvasEl.querySelector('#block-list') || canvasEl;
      var wraps = U.$$('.block-wrap', list);
      var target = wraps[index];
      if (target) list.insertBefore(dropLine, target);
      else list.appendChild(dropLine);
    },

    hideDropLine: function () {
      if (dropLine && dropLine.parentNode) dropLine.parentNode.removeChild(dropLine);
    },

    dropIndex: function (event) {
      var list = canvasEl.querySelector('#block-list');
      if (!list) return 0;
      var wraps = U.$$('.block-wrap', list);
      var y = event.clientY;
      for (var i = 0; i < wraps.length; i++) {
        var rect = wraps[i].getBoundingClientRect();
        if (y < rect.top + rect.height / 2) return i;
      }
      return wraps.length;
    },

    /* ------------------------------------------------ 组件消息 */
    onMessage: function (event) {
      var data = event.data;
      if (!data || typeof data !== 'object') return;
      var iframe = null;
      U.$$('.canvas-article iframe').forEach(function (f) {
        if (f.contentWindow === event.source) iframe = f;
      });
      if (!iframe) return;
      var frame = iframe.closest('.evs-component-frame');
      var wrap = iframe.closest('.block-wrap');

      if (data.type === 'evs:resize' && frame) {
        var h = Number(data.height);
        if (h > 120 && h < 2400) {
          frame.style.height = Math.round(h) + 'px';
          if (wrap) {
            var block = Store.getBlock(wrap.getAttribute('data-block-id'));
            if (block && block.type === 'component' && Math.abs((block.height || 0) - h) > 8) {
              block.height = Math.round(h);
            }
          }
        }
      }
      if (data.type === 'evs:ready' && wrap) {
        wrap.classList.add('is-component-ready');
      }
      if (data.type === 'evs:error' && frame) {
        var fallback = frame.querySelector('.evs-component-fallback');
        if (fallback) {
          fallback.hidden = false;
          fallback.textContent = '组件运行出错：' + (data.message || '未知错误');
        }
      }
    },

    setHint: function (text) {
      var hint = document.getElementById('canvas-hint');
      if (hint) hint.textContent = text;
      var status = document.getElementById('status-text');
      if (status) status.textContent = text;
    },

    /** 给属性面板用：向某个组件 iframe 实时下发参数 */
    pushParams: function (blockId, params) {
      var wrap = canvasEl.querySelector('.block-wrap[data-block-id="' + blockId + '"]');
      var iframe = wrap && wrap.querySelector('iframe');
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage({ type: 'evs:setParams', params: params }, '*');
      }
    },
  };

  window.EVSCanvas = Canvas;
})();
