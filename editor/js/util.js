/**
 * util.js — 编辑器通用工具（DOM、文本标记互转、文件下载、格式化）。
 */
(function () {
  'use strict';

  var U = {
    $: function (sel, root) {
      return (root || document).querySelector(sel);
    },
    $$: function (sel, root) {
      return Array.prototype.slice.call((root || document).querySelectorAll(sel));
    },
    el: function (tag, attrs, children) {
      var node = document.createElement(tag);
      if (attrs) {
        Object.keys(attrs).forEach(function (k) {
          if (k === 'class') node.className = attrs[k];
          else if (k === 'text') node.textContent = attrs[k];
          else if (k === 'html') node.innerHTML = attrs[k];
          else if (k.indexOf('on') === 0) node.addEventListener(k.slice(2), attrs[k]);
          else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
        });
      }
      (children || []).forEach(function (c) {
        if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
      return node;
    },
    uid: function (prefix) {
      return (prefix || 'id') + '-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
    },
    debounce: function (fn, ms) {
      var t = null;
      var wrapped = function () {
        var args = arguments;
        var self = this;
        clearTimeout(t);
        t = setTimeout(function () {
          fn.apply(self, args);
        }, ms);
      };
      wrapped.cancel = function () {
        clearTimeout(t);
      };
      return wrapped;
    },
    clone: function (obj) {
      return JSON.parse(JSON.stringify(obj));
    },
    escape: function (s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    },
    nowTime: function () {
      var d = new Date();
      var p = function (n) {
        return n < 10 ? '0' + n : String(n);
      };
      return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    },
    today: function () {
      var d = new Date();
      var p = function (n) {
        return n < 10 ? '0' + n : String(n);
      };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    },
    download: function (filename, blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(url);
        a.remove();
      }, 400);
    },

    /**
     * 把画布里的 DOM 内容还原成教材的行内标记源码（**粗体**、[链接](url)、$公式$ 等）。
     * 这样教师既可以所见即所得地改字，项目里保存的又始终是纯文本标记。
     */
    htmlToMarkup: function (node) {
      if (typeof node === 'string') {
        var tmp = document.createElement('div');
        tmp.innerHTML = node;
        return U.htmlToMarkup(tmp);
      }
      if (!node) return '';

      function walk(n) {
        var out = '';
        n.childNodes.forEach(function (child) {
          if (child.nodeType === 3) {
            out += child.nodeValue.replace(/\u00a0/g, ' ');
            return;
          }
          if (child.nodeType !== 1) return;
          var tag = child.tagName.toLowerCase();
          var inner = walk(child);
          if (tag === 'br') out += '\n';
          else if (tag === 'strong' || tag === 'b') out += inner.trim() ? '**' + inner + '**' : inner;
          else if (tag === 'em' || tag === 'i') out += inner.trim() ? '*' + inner + '*' : inner;
          else if (tag === 'code') out += '`' + inner + '`';
          else if (tag === 'a') {
            var href = child.getAttribute('href') || '';
            out += href ? '[' + inner + '](' + href + ')' : inner;
          } else if (tag === 'sup') out += '^{' + inner + '}';
          else if (tag === 'sub') out += '_{' + inner + '}';
          else if (child.classList && child.classList.contains('evs-math-inline')) {
            var tex = child.getAttribute('data-tex');
            out += tex ? '$' + tex + '$' : inner;
          } else if (tag === 'div' || tag === 'p') out += (out && !/\n$/.test(out) ? '\n' : '') + inner;
          else out += inner;
        });
        return out;
      }

      return walk(node)
        .replace(/\u200b/g, '')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    },
  };

  window.EVSUtil = U;
})();
