/**
 * panels.js — 左侧面板：页面列表（新增/复制/删除/排序）+ 内容块库 + 专业组件库。
 */
(function () {
  'use strict';

  var U = window.EVSUtil;
  var Store = window.EVSStore;
  var Data = window.EVSData;

  var pageListEl = null;
  var blockGroupsEl = null;
  var componentListEl = null;
  var blockSearchEl = null;
  var componentSearchEl = null;

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function renderPages() {
    if (!pageListEl) return;
    var pages = Store.project.pages;
    pageListEl.innerHTML = pages
      .map(function (page, i) {
        return (
          '<li class="page-item' + (i === Store.pageIndex ? ' is-active' : '') + '" data-page-index="' + i + '">' +
          '<span class="num">' + pad2(i + 1) + '</span>' +
          '<span class="title" title="' + U.escape(page.title) + '">' + U.escape(page.title) + '</span>' +
          '<span class="ops">' +
          '<button data-page-act="up" title="上移">↑</button>' +
          '<button data-page-act="down" title="下移">↓</button>' +
          '<button data-page-act="dup" title="复制">⧉</button>' +
          '<button data-page-act="del" class="danger" title="删除">✕</button>' +
          '</span>' +
          '</li>'
        );
      })
      .join('');
  }

  function renderBlocks(filter) {
    if (!blockGroupsEl) return;
    var keyword = String(filter || '').trim().toLowerCase();
    var groups = {};
    Data.blocks.forEach(function (block) {
      if (keyword && (block.label + ' ' + block.type + ' ' + block.hint).toLowerCase().indexOf(keyword) < 0) return;
      groups[block.category] = groups[block.category] || [];
      groups[block.category].push(block);
    });
    var order = ['文本', '媒体', '版式', '专业'];
    var html = order
      .filter(function (cat) {
        return groups[cat] && groups[cat].length;
      })
      .map(function (cat) {
        return (
          '<div class="block-group"><h3>' + U.escape(cat) + '</h3><div class="block-grid">' +
          groups[cat]
            .map(function (b) {
              return (
                '<button class="block-item" draggable="true" data-block-type="' + U.escape(b.type) + '" title="' + U.escape(b.hint) + '">' +
                '<span class="glyph">' + U.escape(b.glyph) + '</span><span class="label">' + U.escape(b.label) + '</span>' +
                '</button>'
              );
            })
            .join('') +
          '</div></div>'
        );
      })
      .join('');
    blockGroupsEl.innerHTML = html || '<p class="panel-hint">没有匹配的内容块。</p>';
  }

  function renderComponents(filter) {
    if (!componentListEl) return;
    var keyword = String(filter || '').trim().toLowerCase();
    var list = Data.componentList().filter(function (c) {
      if (!keyword) return true;
      return (c.name + ' ' + c.zhName + ' ' + c.purpose + ' ' + c.category).toLowerCase().indexOf(keyword) >= 0;
    });
    componentListEl.innerHTML =
      list
        .map(function (c) {
          return (
            '<div class="component-item" draggable="true" data-component-id="' + U.escape(c.id) + '">' +
            '<div class="comp-head"><span class="comp-badge">◎</span>' +
            '<span class="comp-name">' + U.escape(c.zhName) + '</span>' +
            '<span class="comp-tag">' + U.escape(c.name) + ' v' + U.escape(c.version) + '</span></div>' +
            '<p class="comp-purpose">' + U.escape(c.purpose) + '</p>' +
            '</div>'
          );
        })
        .join('') || '<p class="panel-hint">组件库中还没有登记组件。</p>';
  }

  function bind() {
    if (pageListEl) {
      pageListEl.addEventListener('click', function (event) {
        var item = event.target.closest('[data-page-index]');
        if (!item) return;
        var index = Number(item.getAttribute('data-page-index'));
        var actBtn = event.target.closest('[data-page-act]');
        if (actBtn) {
          var act = actBtn.getAttribute('data-page-act');
          if (act === 'up') Store.movePage(index, -1);
          else if (act === 'down') Store.movePage(index, 1);
          else if (act === 'dup') Store.duplicatePage(index);
          else if (act === 'del') {
            if (Store.project.pages.length <= 1) {
              window.EVSApp.toast('至少要保留一个页面');
              return;
            }
            if (window.confirm('删除页面《' + Store.project.pages[index].title + '》？可以用 Ctrl+Z 撤销。')) {
              Store.removePage(index);
            }
          }
          return;
        }
        if (index !== Store.pageIndex) Store.setPage(index);
      });
    }

    if (blockGroupsEl) {
      blockGroupsEl.addEventListener('dragstart', function (event) {
        var item = event.target.closest('[data-block-type]');
        if (!item) return;
        event.dataTransfer.setData('application/x-evs-block', item.getAttribute('data-block-type'));
        event.dataTransfer.effectAllowed = 'copy';
      });
      blockGroupsEl.addEventListener('click', function (event) {
        var item = event.target.closest('[data-block-type]');
        if (!item) return;
        var type = item.getAttribute('data-block-type');
        var block = Data.makeBlock(type);
        if (!block) return;
        Store.addBlock(block);
        window.EVSCanvas.scrollToBlock(block.id);
      });
    }

    if (componentListEl) {
      componentListEl.addEventListener('dragstart', function (event) {
        var item = event.target.closest('[data-component-id]');
        if (!item) return;
        event.dataTransfer.setData('application/x-evs-component', item.getAttribute('data-component-id'));
        event.dataTransfer.effectAllowed = 'copy';
      });
      componentListEl.addEventListener('click', function (event) {
        var item = event.target.closest('[data-component-id]');
        if (!item) return;
        var block = Data.makeComponentBlock(item.getAttribute('data-component-id'));
        Store.addBlock(block);
        window.EVSCanvas.scrollToBlock(block.id);
      });
    }

    if (blockSearchEl) {
      blockSearchEl.addEventListener('input', function () {
        renderBlocks(blockSearchEl.value);
      });
    }
    if (componentSearchEl) {
      componentSearchEl.addEventListener('input', function () {
        renderComponents(componentSearchEl.value);
      });
    }

    var tabs = U.$$('.tab');
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) {
          var active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        var name = tab.getAttribute('data-tab');
        document.getElementById('tab-blocks').hidden = name !== 'blocks';
        document.getElementById('tab-components').hidden = name !== 'components';
      });
    });

    var addPageBtn = document.getElementById('btn-add-page');
    if (addPageBtn) {
      addPageBtn.addEventListener('click', function () {
        Store.addPage();
      });
    }
  }

  window.EVSPanels = {
    init: function () {
      pageListEl = document.getElementById('page-list');
      blockGroupsEl = document.getElementById('block-groups');
      componentListEl = document.getElementById('component-list');
      blockSearchEl = document.getElementById('block-search');
      componentSearchEl = document.getElementById('component-search');
      renderBlocks('');
      renderComponents('');
      renderPages();
      bind();
    },
    renderPages: renderPages,
    renderBlocks: function () {
      renderBlocks(blockSearchEl ? blockSearchEl.value : '');
    },
    renderComponents: function () {
      renderComponents(componentSearchEl ? componentSearchEl.value : '');
    },
  };
})();
