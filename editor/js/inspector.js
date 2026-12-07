/**
 * inspector.js — 右侧属性面板：按内容块类型生成表单，改动直接写回项目 JSON。
 *
 * 教师只面对"标题文字 / 图片 / 参数"这类概念，不接触 HTML、CSS 或组件内部代码。
 */
(function () {
  'use strict';

  var U = window.EVSUtil;
  var Store = window.EVSStore;
  var Data = window.EVSData;
  var root = null;

  function resolvePreview(src) {
    if (!src) return '';
    if (/^(data:|https?:)/.test(src)) return src;
    if (src.indexOf('asset:') === 0) {
      var id = src.slice(6);
      var asset = (Store.project.assets || []).find(function (a) {
        return a.id === id;
      });
      if (asset) return 'data:' + (asset.mime || 'image/png') + ';base64,' + asset.data;
      return '';
    }
    return '../' + src.replace(/^\.?\//, '');
  }

  function assetOptions(current) {
    var list = Data.assetList().map(function (a) {
      return { value: a.path, label: a.label || a.path };
    });
    (Store.project.assets || []).forEach(function (a) {
      list.push({ value: 'asset:' + a.id, label: '已上传：' + (a.name || a.id) });
    });
    if (current && !list.some(function (o) { return o.value === current; })) {
      list.unshift({ value: current, label: '当前：' + current });
    }
    return list;
  }

  function fieldId(prefix, key, index) {
    return 'insp-' + prefix + '-' + key + (index === undefined || index === null ? '' : '-' + index);
  }

  function renderField(field, value, block, opts) {
    opts = opts || {};
    var prefix = opts.prefix || block.id;
    var index = opts.index;
    var dataAttrs = opts.indexAttr || 'data-key="' + U.escape(field.key) + '"';
    var id = fieldId(prefix, field.key, index);
    var label = field.label || field.key;
    var control = '';
    var hint = field.hint ? '<p class="hint">' + U.escape(field.hint) + '</p>' : '';

    if (field.type === 'textarea') {
      control =
        '<textarea id="' + id + '" ' + dataAttrs + ' rows="' + (field.rows || 4) + '">' + U.escape(value || '') + '</textarea>';
      return '<div class="insp-field"><label for="' + id + '">' + U.escape(label) + '</label>' + control + hint + '</div>';
    }
    if (field.type === 'text' || field.type === 'number') {
      control =
        '<input type="' + (field.type === 'number' ? 'number' : 'text') + '" id="' + id + '" ' + dataAttrs +
        (field.type === 'number' ? ' data-num="1"' : '') +
        ' value="' + U.escape(value === undefined || value === null ? '' : value) + '">';
      return '<div class="insp-field"><label for="' + id + '">' + U.escape(label) + '</label>' + control + hint + '</div>';
    }
    if (field.type === 'select') {
      control =
        '<select id="' + id + '" ' + dataAttrs + '>' +
        (field.options || [])
          .map(function (o) {
            var v = o.value;
            return '<option value="' + U.escape(v) + '"' + (String(v) === String(value) ? ' selected' : '') + '>' + U.escape(o.label) + '</option>';
          })
          .join('') +
        '</select>';
      return '<div class="insp-field"><label for="' + id + '">' + U.escape(label) + '</label>' + control + hint + '</div>';
    }
    if (field.type === 'boolean') {
      return (
        '<div class="insp-field"><label class="insp-check" for="' + id + '">' +
        '<input type="checkbox" id="' + id + '" ' + dataAttrs + (value ? ' checked' : '') + '>' +
        U.escape(label) + '</label>' + hint + '</div>'
      );
    }
    if (field.type === 'lines') {
      var lines = (value || []).join('\n');
      control = '<textarea id="' + id + '" ' + dataAttrs + ' rows="' + (field.rows || 6) + '">' + U.escape(lines) + '</textarea>';
      return '<div class="insp-field"><label for="' + id + '">' + U.escape(label) + '</label>' + control + hint + '</div>';
    }
    if (field.type === 'grid') {
      var text = (value || [])
        .map(function (row) {
          return Array.isArray(row) ? row.join(' | ') : String(row);
        })
        .join('\n');
      control = '<textarea id="' + id + '" ' + dataAttrs + ' rows="' + (field.rows || 7) + '">' + U.escape(text) + '</textarea>';
      return '<div class="insp-field"><label for="' + id + '">' + U.escape(label) + '</label>' + control + hint + '</div>';
    }
    if (field.type === 'image') {
      var preview = resolvePreview(value);
      var options = assetOptions(value)
        .map(function (o) {
          return '<option value="' + U.escape(o.value) + '"' + (o.value === value ? ' selected' : '') + '>' + U.escape(o.label) + '</option>';
        })
        .join('');
      control =
        '<div class="image-picker">' +
        '<div class="image-preview">' +
        (preview ? '<img src="' + U.escape(preview) + '" alt="">' : '') +
        '<code>' + U.escape(value || '未选择') + '</code>' +
        '</div>' +
        '<select ' + dataAttrs + '>' + '<option value="">— 从素材库选择 —</option>' + options + '</select>' +
        '<input type="text" ' + dataAttrs + ' value="' + U.escape(value === 'undefined' ? '' : value || '') + '" placeholder="或填写相对路径 assets/img/…">' +
        '<input type="file" accept="image/*" data-upload="' + U.escape(field.key) + '">' +
        '</div>';
      return '<div class="insp-field"><label for="' + id + '">' + U.escape(label) + '</label>' + control + hint + '</div>';
    }
    if (field.type === 'repeater') {
      var items = value || [];
      var cards = items
        .map(function (item, i) {
          var inner = (field.itemFields || [])
            .map(function (f) {
              return renderField(f, item[f.key], block, { prefix: prefix + '-' + field.key, index: i, indexAttr: 'data-key="' + f.key + '" data-index="' + i + '"' });
            })
            .join('');
          return (
            '<div class="repeater-item" data-rep-index="' + i + '">' +
            '<div class="rep-head"><span>第 ' + (i + 1) + ' 项</span>' +
            '<button type="button" data-rep-remove="' + i + '" data-key="' + U.escape(field.key) + '">删除</button></div>' +
            inner +
            '</div>'
          );
        })
        .join('');
      return (
        '<div class="insp-field"><span class="lbl">' + U.escape(label) + '</span>' +
        '<div class="repeater" data-rep-key="' + U.escape(field.key) + '">' + cards + '</div>' +
        '<button type="button" class="mini-btn repeater-add" data-rep-add="' + U.escape(field.key) + '">＋ ' + U.escape(field.addLabel || '添加一项') + '</button>' +
        hint + '</div>'
      );
    }
    if (field.type === 'params') {
      var comp = Data.componentsById[block.componentId];
      if (!comp) return '<div class="insp-field"><span class="lbl">组件参数</span><p class="hint">该组件未在组件库登记。</p></div>';
      var params = block.params || {};
      var rows = (comp.params || [])
        .map(function (p) {
          var val = params[p.key] !== undefined ? params[p.key] : p.default;
          if (p.type === 'boolean') {
            return (
              '<div class="insp-field"><label class="insp-check" for="' + fieldId(prefix, p.key) + '">' +
              '<input type="checkbox" id="' + fieldId(prefix, p.key) + '" data-param="' + U.escape(p.key) + '"' + (val ? ' checked' : '') + '>' +
              U.escape(p.label) + '</label></div>'
            );
          }
          if (p.type === 'select') {
            return (
              '<div class="insp-field"><label for="' + fieldId(prefix, p.key) + '">' + U.escape(p.label) + '</label>' +
              '<select id="' + fieldId(prefix, p.key) + '" data-param="' + U.escape(p.key) + '">' +
              (p.options || [])
                .map(function (o) {
                  return '<option value="' + U.escape(o.value) + '"' + (String(o.value) === String(val) ? ' selected' : '') + '>' + U.escape(o.label) + '</option>';
                })
                .join('') +
              '</select></div>'
            );
          }
          var step = p.step || (p.type === 'range' ? 1 : 'any');
          return (
            '<div class="insp-field"><label for="' + fieldId(prefix, p.key) + '">' + U.escape(p.label) +
            '<span class="val" data-param-val="' + U.escape(p.key) + '">' + U.escape(String(val)) + '</span></label>' +
            '<input type="range" id="' + fieldId(prefix, p.key) + '" data-param="' + U.escape(p.key) + '" min="' + (p.min !== undefined ? p.min : 0) +
            '" max="' + (p.max !== undefined ? p.max : 100) + '" step="' + step + '" value="' + U.escape(val) + '">' +
            '</div>'
          );
        })
        .join('');
      return (
        '<div class="insp-section"><h3>组件参数</h3>' + rows +
        '<p class="hint">修改参数会实时下发到组件；重新打开项目后仍保留这里保存的值。</p></div>'
      );
    }
    return '';
  }

  function commitBlockPatch(blockId, patch, key) {
    Store.updateBlock(blockId, patch, { key: 'insp:' + blockId + ':' + (key || Object.keys(patch).join(',')), reason: 'inspector' });
  }

  /* ------------------------------------------------------------ 页面/项目面板 */
  function renderPagePanel() {
    var page = Store.getPage();
    var meta = Store.project.meta;
    var cover = meta.cover || {};
    var componentsOnPage = (page.blocks || []).filter(function (b) {
      return b.type === 'component';
    });

    return (
      '<div class="insp-head"><span class="tag">页面</span><strong>页面设置</strong></div>' +
      '<div class="insp-section">' +
      '<div class="insp-field"><label for="insp-page-title">页面标题</label>' +
      '<input type="text" id="insp-page-title" data-page="title" value="' + U.escape(page.title) + '"></div>' +
      '<div class="insp-field"><label for="insp-page-slug">页面地址（导出文件名）</label>' +
      '<input type="text" id="insp-page-slug" data-page="slug" value="' + U.escape(page.slug || '') + '">' +
      '<p class="hint">建议用英文小写与短横线，例如 camera-model。</p></div>' +
      '<div class="insp-field"><label for="insp-page-summary">导语（摘要）</label>' +
      '<textarea id="insp-page-summary" data-page="summary" rows="3">' + U.escape(page.summary || '') + '</textarea></div>' +
      '<div class="insp-actions">' +
      '<button class="mini-btn" id="insp-page-up">页面上移</button>' +
      '<button class="mini-btn" id="insp-page-down">页面下移</button>' +
      '<button class="mini-btn" id="insp-page-dup">复制页面</button>' +
      '<button class="mini-btn" id="insp-page-del">删除页面</button>' +
      '</div>' +
      '</div>' +
      '<div class="insp-section">' +
      '<h3>本页组件</h3>' +
      (componentsOnPage.length
        ? '<ul class="insp-list">' +
          componentsOnPage
            .map(function (b) {
              var comp = Data.componentsById[b.componentId];
              return '<li>' + U.escape(comp ? comp.zhName : b.componentId) + ' <span class="muted">v' + U.escape(comp ? comp.version : '?') + '</span></li>';
            })
            .join('') +
          '</ul>'
        : '<p class="insp-empty">这一页还没有交互组件，可从左侧「组件库」拖入。</p>') +
      '</div>' +
      '<div class="insp-section">' +
      '<h3>教材信息</h3>' +
      '<div class="insp-field"><label for="insp-meta-title">教材名称</label>' +
      '<input type="text" id="insp-meta-title" data-meta="title" value="' + U.escape(meta.title || '') + '"></div>' +
      '<div class="insp-field"><label for="insp-meta-chapter">章节标识</label>' +
      '<input type="text" id="insp-meta-chapter" data-meta="chapterLabel" value="' + U.escape(meta.chapterLabel || '') + '"></div>' +
      '<div class="insp-field"><label for="insp-meta-author">作者</label>' +
      '<input type="text" id="insp-meta-author" data-meta="author" value="' + U.escape(meta.author || '') + '"></div>' +
      '<div class="insp-field"><label for="insp-meta-version">版本</label>' +
      '<input type="text" id="insp-meta-version" data-meta="version" value="' + U.escape(meta.version || '') + '"></div>' +
      '<div class="insp-field"><label for="insp-cover-abstract">封面摘要</label>' +
      '<textarea id="insp-cover-abstract" data-cover="abstract" rows="3">' + U.escape(cover.abstract || '') + '</textarea></div>' +
      '<div class="insp-field"><label for="insp-cover-objectives">学习目标（一行一条）</label>' +
      '<textarea id="insp-cover-objectives" data-cover-objectives rows="4">' + U.escape((cover.objectives || []).join('\n')) + '</textarea></div>' +
      '</div>' +
      '<p class="insp-note">提示：点击画布中的内容块可以编辑它的属性；双击文字可直接改字。</p>'
    );
  }

  /* ------------------------------------------------------------ 内容块面板 */
  function renderBlockPanel(block) {
    var def = Data.blockByType(block.type);
    var comp = block.type === 'component' ? Data.componentsById[block.componentId] : null;
    var fields = (def && def.fields) || [];
    var body = fields.map(function (f) {
      return renderField(f, block[f.key], block);
    }).join('');

    if (block.type === 'component') {
      var options = Data.componentList()
        .map(function (c) {
          return '<option value="' + U.escape(c.id) + '"' + (c.id === block.componentId ? ' selected' : '') + '>' + U.escape(c.zhName + ' · ' + c.name) + '</option>';
        })
        .join('');
      body =
        '<div class="insp-section"><h3>组件</h3>' +
        '<div class="insp-field"><label for="insp-comp-id">选择组件</label>' +
        '<select id="insp-comp-id" data-comp-select>' + options + '</select>' +
        (comp ? '<p class="hint">' + U.escape(comp.purpose || '') + '</p>' : '') +
        '</div>' +
        '<div class="insp-field"><label for="insp-comp-height">展示高度（px）</label>' +
        '<input type="number" id="insp-comp-height" data-block-field="height" min="320" max="1400" step="20" value="' + U.escape(block.height || 620) + '">' +
        '<p class="hint">组件会按自身内容上报高度，这里是最小展示高度。</p></div>' +
        '</div>' +
        (comp ? renderField({ type: 'params', key: 'params' }, block.params || {}, block) : '') +
        body;
    }

    var note = '';
    if (block.type === 'component' && comp) {
      note =
        '<p class="insp-note">组件 <strong>' + U.escape(comp.name) + ' v' + U.escape(comp.version) + '</strong> 由组件库统一维护；' +
        '参数保存在项目里，升级组件不会改动已有教材。</p>';
    }

    return (
      '<div class="insp-head"><span class="tag">' + U.escape(def ? def.label : block.type) + '</span>' +
      '<strong>' + U.escape(def ? def.hint : '内容块') + '</strong></div>' +
      body +
      '<div class="insp-actions">' +
      '<button class="mini-btn" data-block-act="up">上移</button>' +
      '<button class="mini-btn" data-block-act="down">下移</button>' +
      '<button class="mini-btn" data-block-act="dup">复制</button>' +
      '<button class="mini-btn" data-block-act="del">删除</button>' +
      '</div>' +
      note
    );
  }

  /* ------------------------------------------------------------ 渲染与事件 */
  function getBlock() {
    return Store.getSelectedBlock();
  }

  function render() {
    if (!root) return;
    var block = getBlock();
    root.innerHTML = block ? renderBlockPanel(block) : renderPagePanel();
    bind();
  }

  function bind() {
    if (!root) return;
    root.querySelectorAll('[data-page]').forEach(function (input) {
      var handler = function () {
        var patch = {};
        patch[input.getAttribute('data-page')] = input.value;
        Store.updatePage(patch, { key: 'page:' + input.getAttribute('data-page'), reason: 'inspector' });
      };
      input.addEventListener('input', handler);
      input.addEventListener('change', handler);
    });

    root.querySelectorAll('[data-meta]').forEach(function (input) {
      var handler = function () {
        var patch = {};
        patch[input.getAttribute('data-meta')] = input.value;
        Store.updateMeta(patch, { key: 'meta:' + input.getAttribute('data-meta'), reason: 'inspector' });
      };
      input.addEventListener('input', handler);
      input.addEventListener('change', handler);
    });

    var coverAbstract = root.querySelector('[data-cover]');
    if (coverAbstract) {
      coverAbstract.addEventListener('input', function () {
        Store.updateMeta({ cover: { abstract: coverAbstract.value } }, { key: 'cover:abstract', reason: 'inspector' });
      });
    }
    var objectives = root.querySelector('[data-cover-objectives]');
    if (objectives) {
      objectives.addEventListener('input', function () {
        var list = Data.conv.textToLines(objectives.value);
        Store.updateMeta({ cover: { objectives: list } }, { key: 'cover:objectives', reason: 'inspector' });
      });
    }

    root.querySelectorAll('[data-block-field]').forEach(function (input) {
      input.addEventListener('change', function () {
        var block = getBlock();
        if (!block) return;
        var key = input.getAttribute('data-block-field');
        var patch = {};
        patch[key] = key === 'height' ? Number(input.value) : input.value;
        commitBlockPatch(block.id, patch, key);
      });
    });

    var compSelect = root.querySelector('[data-comp-select]');
    if (compSelect) {
      compSelect.addEventListener('change', function () {
        var block = getBlock();
        if (!block) return;
        var comp = Data.componentsById[compSelect.value];
        commitBlockPatch(
          block.id,
          {
            componentId: compSelect.value,
            params: Data.defaultParams(compSelect.value),
            height: comp && comp.defaultSize ? comp.defaultSize.h : block.height,
          },
          'component',
        );
      });
    }

    // 普通字段：text / textarea / lines / grid / select / boolean
    root.querySelectorAll('[data-key]').forEach(function (input) {
      if (input.hasAttribute('data-index')) return; // repeater 内部字段由下一段处理
      var evt = input.tagName === 'SELECT' || input.type === 'checkbox' ? 'change' : 'input';
      input.addEventListener(evt, function () {
        var block = getBlock();
        if (!block) return;
        var key = input.getAttribute('data-key');
        var def = Data.blockByType(block.type);
        var field = ((def && def.fields) || []).find(function (f) {
          return f.key === key;
        });
        if (!field) return;

        var value;
        if (field.type === 'lines') value = Data.conv.textToLines(input.value);
        else if (field.type === 'grid') value = Data.conv.textToRows(input.value);
        else if (field.type === 'text' && key === 'headers') value = Data.conv.textToHeaders(input.value);
        else if (field.type === 'boolean') value = input.checked;
        else if (field.type === 'select') value = isNaN(Number(input.value)) || input.value === '' ? input.value : Number(input.value);
        else value = input.value;

        var patch = {};
        patch[key] = value;
        if (field.onChange && typeof field.onChange === 'function') {
          var clone = U.clone(block);
          field.onChange(clone, value);
          patch.columns = clone.columns;
        }
        commitBlockPatch(block.id, patch, key);
      });
    });

    // repeater：内部 items 字段
    root.querySelectorAll('[data-index]').forEach(function (input) {
      var evt = input.tagName === 'SELECT' || input.type === 'checkbox' ? 'change' : 'input';
      input.addEventListener(evt, function () {
        var block = getBlock();
        if (!block) return;
        var repKey = null;
        var node = input.closest('[data-rep-key]');
        if (node) repKey = node.getAttribute('data-rep-key');
        if (!repKey) return;
        var index = Number(input.getAttribute('data-index'));
        var key = input.getAttribute('data-key');
        var arr = U.clone(block[repKey] || []);
        arr[index] = arr[index] || {};
        if (input.type === 'checkbox') arr[index][key] = input.checked;
        else if (input.hasAttribute('data-num')) arr[index][key] = Number(input.value);
        else arr[index][key] = input.value;
        var patch = {};
        patch[repKey] = arr;
        commitBlockPatch(block.id, patch, repKey + ':' + index + ':' + key);
      });
    });

    root.querySelectorAll('[data-rep-add]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var block = getBlock();
        if (!block) return;
        var key = btn.getAttribute('data-rep-add');
        var def = Data.blockByType(block.type);
        var field = ((def && def.fields) || []).find(function (f) { return f.key === key; });
        var arr = U.clone(block[key] || []);
        arr.push(field && field.factory ? field.factory() : {});
        var patch = {};
        patch[key] = arr;
        commitBlockPatch(block.id, patch, key + ':add');
      });
    });

    root.querySelectorAll('[data-rep-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var block = getBlock();
        if (!block) return;
        var key = btn.getAttribute('data-key');
        var arr = U.clone(block[key] || []);
        arr.splice(Number(btn.getAttribute('data-rep-remove')), 1);
        var patch = {};
        patch[key] = arr;
        commitBlockPatch(block.id, patch, key + ':remove');
      });
    });

    // 组件参数
    root.querySelectorAll('[data-param]').forEach(function (input) {
      var evt = input.type === 'checkbox' || input.tagName === 'SELECT' ? 'change' : 'input';
      input.addEventListener(evt, function () {
        var block = getBlock();
        if (!block) return;
        var key = input.getAttribute('data-param');
        var params = Object.assign({}, block.params || {});
        params[key] = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
        var readout = root.querySelector('[data-param-val="' + key + '"]');
        if (readout) readout.textContent = String(params[key]);
        Store.commit(
          function (project) {
            var page = project.pages[Store.pageIndex];
            var target = page.blocks.find(function (b) { return b.id === block.id; });
            if (target) target.params = params;
          },
          { key: 'param:' + block.id + ':' + key, reason: 'inspector', silent: true },
        );
        window.EVSCanvas.pushParams(block.id, params);
      });
    });

    // 图片上传
    root.querySelectorAll('[data-upload]').forEach(function (input) {
      input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        if (!file) return;
        var fieldKey = input.getAttribute('data-upload');
        var block = getBlock();
        var reader = new FileReader();
        reader.onload = function () {
          var result = String(reader.result || '');
          var base64 = result.split(',')[1] || '';
          var ext = (file.name.split('.').pop() || 'png').toLowerCase();
          var asset = {
            id: 'a-' + Date.now().toString(36),
            name: file.name,
            ext: ext,
            mime: file.type || 'image/' + ext,
            data: base64,
          };
          var src = 'asset:' + asset.id;
          Store.commit(
            function (project) {
              project.assets = project.assets || [];
              project.assets.push(asset);
              var page = project.pages[Store.pageIndex];
              var target = page.blocks.find(function (b) {
                return b.id === (block ? block.id : null);
              });
              if (target) target[fieldKey] = src;
            },
            { reason: 'upload-image' },
          );
        };
        reader.readAsDataURL(file);
      });
    });

    // 页面操作
    var bindPageBtn = function (id, fn) {
      var btn = root.querySelector(id);
      if (btn) btn.addEventListener('click', fn);
    };
    bindPageBtn('#insp-page-up', function () { Store.movePage(Store.pageIndex, -1); });
    bindPageBtn('#insp-page-down', function () { Store.movePage(Store.pageIndex, 1); });
    bindPageBtn('#insp-page-dup', function () { Store.duplicatePage(Store.pageIndex); });
    bindPageBtn('#insp-page-del', function () {
      if (!window.confirm('删除当前页面？可以用 Ctrl+Z 撤销。')) return;
      Store.removePage(Store.pageIndex);
    });

    root.querySelectorAll('[data-block-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var block = getBlock();
        if (!block) return;
        var act = btn.getAttribute('data-block-act');
        if (act === 'up') Store.moveBlock(block.id, -1);
        else if (act === 'down') Store.moveBlock(block.id, 1);
        else if (act === 'dup') Store.duplicateBlock(block.id);
        else if (act === 'del') Store.removeBlock(block.id);
      });
    });
  }

  window.EVSInspector = {
    init: function (element) {
      root = element;
      render();
    },
    render: render,
    refresh: function () {
      render();
    },
  };
})();
