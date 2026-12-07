/**
 * render-blocks.js — 教材内容块的唯一渲染内核。
 *
 * 编辑画布、预览、导出网页全部调用这里，所以"编辑器里看到的样子"和"发布出去的样子"
 * 是同一份代码产出的，避免两套样式走形。
 *
 * 同时兼容两种运行环境：
 *   - 浏览器：window.EVSBlocks
 *   - Node：module.exports（导出构建脚本、验收脚本使用）
 *
 * 约定：内容块数据来自项目 JSON（projects/<id>/project.json），HTML 只是渲染结果。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EVSBlocks = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MATH_GREEK = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η',
    theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π',
    rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ',
    Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  };

  var MATH_SYMBOLS = {
    cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', approx: '≈', neq: '≠',
    le: '≤', leq: '≤', ge: '≥', geq: '≥', ll: '≪', gg: '≫', infty: '∞',
    to: '→', rightarrow: '→', leftarrow: '←', mapsto: '↦', partial: '∂', nabla: '∇',
    sum: '∑', prod: '∏', int: '∫', in: '∈', notin: '∉', forall: '∀', exists: '∃',
    angle: '∠', perp: '⊥', parallel: '∥', circ: '∘', degree: '°', prime: '′',
    ldots: '…', cdots: '⋯', quad: '\u2003', qquad: '\u2003\u2003',
  };

  function escapeHtml(input) {
    return String(input === undefined || input === null ? '' : input)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(input) {
    return escapeHtml(input).replace(/\n/g, ' ');
  }

  /* ------------------------------------------------------------------ *
   * 数学公式：一个很小的 TeX 子集，离线可用，不依赖 KaTeX。
   * 支持 \frac \sqrt ^ _ \text、希腊字母与常用算子。
   * ------------------------------------------------------------------ */
  function mathToHtml(tex, depth) {
    depth = depth || 0;
    if (depth > 6) return escapeHtml(tex);
    var src = String(tex == null ? '' : tex);
    var out = '';
    var i = 0;

    function readGroup() {
      // 读取 {...} 或单个字符
      skipSpaces();
      if (src[i] === '{') {
        var level = 0;
        var start = i + 1;
        for (; i < src.length; i++) {
          if (src[i] === '{') level++;
          else if (src[i] === '}') {
            level--;
            if (level === 0) {
              var inner = src.slice(start, i);
              i++;
              return inner;
            }
          }
        }
        return src.slice(start);
      }
      var ch = src[i] || '';
      i++;
      return ch;
    }

    function skipSpaces() {
      while (i < src.length && /\s/.test(src[i])) i++;
    }

    while (i < src.length) {
      var ch = src[i];
      if (ch === '\\') {
        i++;
        if (src[i] === '\\') {
          out += '<br>';
          i++;
          continue;
        }
        var name = '';
        while (i < src.length && /[a-zA-Z]/.test(src[i])) {
          name += src[i];
          i++;
        }
        if (!name) {
          out += escapeHtml(src[i] || '');
          i++;
          continue;
        }
        if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
          var num = readGroup();
          var den = readGroup();
          out +=
            '<span class="evs-frac"><span class="evs-frac-num">' +
            mathToHtml(num, depth + 1) +
            '</span><span class="evs-frac-den">' +
            mathToHtml(den, depth + 1) +
            '</span></span>';
          continue;
        }
        if (name === 'sqrt') {
          var radicand = readGroup();
          out +=
            '<span class="evs-sqrt">√<span class="evs-sqrt-in">' +
            mathToHtml(radicand, depth + 1) +
            '</span></span>';
          continue;
        }
        if (name === 'text' || name === 'mathrm' || name === 'operatorname' || name === 'textrm') {
          var txt = readGroup();
          out += '<span class="evs-math-text">' + escapeHtml(txt) + '</span>';
          continue;
        }
        if (name === 'left' || name === 'right' || name === 'displaystyle' || name === 'limits') {
          continue;
        }
        if (MATH_GREEK[name]) {
          out += '<span class="evs-math-greek">' + MATH_GREEK[name] + '</span>';
          continue;
        }
        if (MATH_SYMBOLS[name]) {
          out += '<span class="evs-math-op">' + MATH_SYMBOLS[name] + '</span>';
          continue;
        }
        out += escapeHtml(name);
        continue;
      }
      if (ch === '^' || ch === '_') {
        i++;
        var arg = readGroup();
        var tag = ch === '^' ? 'sup' : 'sub';
        out += '<' + tag + '>' + mathToHtml(arg, depth + 1) + '</' + tag + '>';
        continue;
      }
      if (ch === '{') {
        var group = readGroup();
        out += mathToHtml(group, depth + 1);
        continue;
      }
      if (ch === '*') {
        out += '·';
        i++;
        continue;
      }
      if (/\s/.test(ch)) {
        out += ' ';
        i++;
        continue;
      }
      out += escapeHtml(ch);
      i++;
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * 行内标记：**粗体** *斜体* `代码` [文字](链接) $公式$
   * 先整体转义，再替换白名单标记，渲染结果不会带入原始 HTML。
   * ------------------------------------------------------------------ */
  function inline(text) {
    var s = escapeHtml(text);
    var store = [];
    function stash(html) {
      store.push(html);
      return '\u0000' + (store.length - 1) + '\u0000';
    }

    s = s.replace(/\$([^$\n]+?)\$/g, function (m, tex) {
      // data-tex 让编辑器能把行内公式还原回源码继续编辑
      return stash('<span class="evs-math-inline" data-tex="' + escapeAttr(tex) + '">' + mathToHtml(tex) + '</span>');
    });
    s = s.replace(/`([^`\n]+?)`/g, function (m, code) {
      return stash('<code class="evs-code">' + code + '</code>');
    });
    s = s.replace(/\[([^\]\n]+?)\]\(([^)\s]+?)\)/g, function (m, label, href) {
      var safe = /^(https?:\/\/|\/|\.\/|\.\.\/|#|mailto:)/i.test(href) ? href : '#';
      return stash(
        '<a class="evs-link" href="' + safe + '"' + (/^https?:/i.test(safe) ? ' target="_blank" rel="noopener"' : '') + '>' + label + '</a>',
      );
    });
    s = s.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+?)\*/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, function (m, idx) {
      return store[Number(idx)];
    });
  }

  /* ------------------------------------------------------------------ *
   * 图标：卡片、提示框用的极简线性图标，不依赖图标字体。
   * ------------------------------------------------------------------ */
  var ICONS = {
    camera:
      '<path d="M4 8h3l1.5-2h7L17 8h3v10H4z"/><circle cx="12" cy="13" r="3.4"/>',
    pixel:
      '<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/>',
    detect:
      '<rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><path d="M8 9.5h4v4H8z"/><path d="M15 12h3"/>',
    measure:
      '<path d="M3 15.5 15.5 3 21 8.5 8.5 21z"/><path d="M7 12l2 2M10 9l2 2M13 6l2 2"/>',
    reconstruct:
      '<path d="M12 3 4 8v8l8 5 8-5V8z"/><path d="M4 8l8 5 8-5M12 13v8"/>',
    monitor:
      '<path d="M3 18V9l6-4 6 4v9"/><path d="M15 18V11l3-2 3 2v7"/><path d="M3 18h18"/>',
    maintain:
      '<path d="M14.5 4a4.5 4.5 0 0 0-4 6.6L4 17l3 3 6.4-6.5A4.5 4.5 0 1 0 14.5 4z"/>',
    ai:
      '<rect x="6" y="6" width="12" height="12" rx="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M9 21v1M15 21v1"/>',
    twin:
      '<path d="M12 3 5 7v10l7 4 7-4V7z"/><path d="M9 12h6M12 9v6"/>',
    map:
      '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
    light:
      '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/>',
    target:
      '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.6"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    book:
      '<path d="M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M17 7h2v13H8"/>',
  };

  function iconSvg(name, cls) {
    var path = ICONS[name] || ICONS.target;
    return (
      '<svg class="evs-icon ' +
      (cls || '') +
      '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      path +
      '</svg>'
    );
  }

  /* ------------------------------------------------------------------ *
   * 各内容块渲染
   * ------------------------------------------------------------------ */
  function attr(name, value) {
    if (value === undefined || value === null || value === '' || value === false) return '';
    if (value === true) return ' ' + name;
    return ' ' + name + '="' + escapeAttr(value) + '"';
  }

  function assetUrl(ctx, src) {
    if (!src) return '';
    if (ctx && typeof ctx.resolveAsset === 'function') {
      var resolved = ctx.resolveAsset(src);
      if (resolved) return resolved;
    }
    if (/^(https?:|data:|blob:|\/)/i.test(src)) return src;
    return (ctx && ctx.base ? ctx.base : '') + String(src).replace(/^\.?\//, '');
  }

  function componentSrc(ctx, comp, params) {
    if (!comp) return '';
    var rel = String(comp.entry || '').replace(/^component-library\//, '');
    var base = (ctx && ctx.componentBase) || 'component-library/';
    var qs = 'p=' + encodeURIComponent(JSON.stringify(params || {}));
    return base + rel + '?' + qs;
  }

  function caption(text, cls) {
    if (!text) return '';
    return '<figcaption class="evs-caption' + (cls ? ' ' + cls : '') + '">' + inline(text) + '</figcaption>';
  }

  var renderers = {
    heading: function (b) {
      var level = Math.min(4, Math.max(2, Number(b.level) || 2));
      var tag = 'h' + level;
      var id = 'h-' + (b.id || '');
      return (
        '<' + tag + ' class="evs-heading" id="' + escapeAttr(id) + '"' + attr('data-block-id', b.id) + ' data-edit="text">' +
        inline(b.text) +
        '</' + tag + '>'
      );
    },

    paragraph: function (b) {
      return '<p class="evs-p"' + attr('data-block-id', b.id) + ' data-edit="text">' + inline(b.text) + '</p>';
    },

    quote: function (b) {
      return (
        '<figure class="evs-quote"' + attr('data-block-id', b.id) + '>' +
        '<blockquote data-edit="text">' + inline(b.text) + '</blockquote>' +
        (b.cite ? '<figcaption class="evs-cite">' + inline(b.cite) + '</figcaption>' : '') +
        '</figure>'
      );
    },

    list: function (b) {
      var tag = b.ordered ? 'ol' : 'ul';
      var items = (b.items || []).map(function (it) {
        return '<li>' + inline(it) + '</li>';
      });
      return '<' + tag + ' class="evs-list"' + attr('data-block-id', b.id) + attr('data-edit', 'items') + '>' + items.join('') + '</' + tag + '>';
    },

    image: function (b, ctx) {
      var width = b.width || 'inset';
      var cls = 'evs-figure evs-figure--' + width + ' evs-align-' + (b.align || 'center');
      return (
        '<figure class="' + cls + '"' + attr('data-block-id', b.id) + '>' +
        '<img src="' + escapeAttr(assetUrl(ctx, b.src)) + '" alt="' + escapeAttr(b.alt || '') + '" loading="lazy" decoding="async">' +
        caption(b.caption) +
        '</figure>'
      );
    },

    gallery: function (b, ctx) {
      var cols = Math.min(4, Math.max(1, Number(b.columns) || 2));
      var items = (b.items || [])
        .map(function (it) {
          return (
            '<figure class="evs-gallery-item">' +
            '<img src="' + escapeAttr(assetUrl(ctx, it.src)) + '" alt="' + escapeAttr(it.alt || '') + '" loading="lazy" decoding="async">' +
            (it.caption ? '<figcaption class="evs-caption">' + inline(it.caption) + '</figcaption>' : '') +
            '</figure>'
          );
        })
        .join('');
      return (
        '<div class="evs-figure evs-figure--' + (b.width || 'full') + '"' + attr('data-block-id', b.id) + '>' +
        '<div class="evs-gallery evs-gallery--' + cols + '">' + items + '</div>' +
        (b.caption ? caption(b.caption, 'evs-caption--block') : '') +
        '</div>'
      );
    },

    video: function (b, ctx) {
      var inner = '';
      if (b.provider === 'external' && b.src) {
        inner = '<iframe src="' + escapeAttr(b.src) + '" title="' + escapeAttr(b.title || '视频') + '" loading="lazy" allowfullscreen referrerpolicy="no-referrer"></iframe>';
      } else if (b.src) {
        inner =
          '<video controls preload="metadata" playsinline' + (b.poster ? ' poster="' + escapeAttr(assetUrl(ctx, b.poster)) + '"' : '') + '>' +
          '<source src="' + escapeAttr(assetUrl(ctx, b.src)) + '">' +
          '当前浏览器不支持 video 标签，可' +
          '<a href="' + escapeAttr(assetUrl(ctx, b.src)) + '">下载视频文件</a>查看。' +
          '</video>';
      } else {
        inner =
          '<div class="evs-video-empty">' +
          iconSvg('camera') +
          '<p>尚未选择视频文件。在编辑器右侧属性面板选择本地视频或填写外链地址。</p>' +
          '</div>';
      }
      return (
        '<figure class="evs-figure evs-figure--' + (b.width || 'wide') + '"' + attr('data-block-id', b.id) + '>' +
        '<div class="evs-video-frame">' + inner + '</div>' +
        caption(b.caption) +
        '</figure>'
      );
    },

    formula: function (b) {
      return (
        '<figure class="evs-formula"' + attr('data-block-id', b.id) + '>' +
        '<div class="evs-formula-body"><span class="evs-formula-math">' + mathToHtml(b.tex) + '</span>' +
        (b.number ? '<span class="evs-formula-number">(' + escapeHtml(b.number) + ')</span>' : '') +
        '</div>' +
        (b.caption ? '<figcaption class="evs-caption">' + inline(b.caption) + '</figcaption>' : '') +
        '</figure>'
      );
    },

    callout: function (b) {
      var variant = b.variant || 'info';
      return (
        '<aside class="evs-callout evs-callout--' + escapeAttr(variant) + '"' + attr('data-block-id', b.id) + '>' +
        '<div class="evs-callout-head">' + iconSvg(variant === 'warn' ? 'light' : variant === 'lab' ? 'target' : 'book') +
        '<span>' + inline(b.title || '') + '</span></div>' +
        '<div class="evs-callout-body" data-edit="text">' + inline(b.text || '') + '</div>' +
        '</aside>'
      );
    },

    columns: function (b) {
      var cols = Math.min(3, Math.max(2, Number(b.count) || 2));
      var inner = (b.columns || [])
        .map(function (c) {
          return (
            '<div class="evs-col">' +
            (c.heading ? '<h4 class="evs-col-heading">' + inline(c.heading) + '</h4>' : '') +
            '<p>' + inline(c.text) + '</p></div>'
          );
        })
        .join('');
      return '<div class="evs-columns evs-columns--' + cols + '"' + attr('data-block-id', b.id) + '>' + inner + '</div>';
    },

    card: function (b) {
      var cols = Math.min(4, Math.max(1, Number(b.columns) || 3));
      var inner = (b.items || [])
        .map(function (it) {
          return (
            '<div class="evs-card">' +
            '<div class="evs-card-icon">' + iconSvg(it.icon) + '</div>' +
            '<h4 class="evs-card-title">' + inline(it.title || '') + '</h4>' +
            '<p class="evs-card-text">' + inline(it.text || '') + '</p>' +
            '</div>'
          );
        })
        .join('');
      return (
        '<div class="evs-figure evs-figure--' + (b.width || 'wide') + '"' + attr('data-block-id', b.id) + '>' +
        '<div class="evs-cards evs-cards--' + cols + '">' + inner + '</div>' +
        caption(b.caption) +
        '</div>'
      );
    },

    table: function (b) {
      var head = (b.headers || [])
        .map(function (h) {
          return '<th scope="col">' + inline(h) + '</th>';
        })
        .join('');
      var rows = (b.rows || [])
        .map(function (r) {
          return '<tr>' + r.map(function (cell) { return '<td>' + inline(cell) + '</td>'; }).join('') + '</tr>';
        })
        .join('');
      return (
        '<figure class="evs-figure evs-figure--' + (b.width || 'wide') + '"' + attr('data-block-id', b.id) + '>' +
        '<div class="evs-table-wrap"><table class="evs-table">' +
        (head ? '<thead><tr>' + head + '</tr></thead>' : '') +
        '<tbody>' + rows + '</tbody></table></div>' +
        caption(b.caption) +
        '</figure>'
      );
    },

    flow: function (b) {
      var dir = b.direction === 'v' ? 'evs-flow--v' : 'evs-flow--h';
      var steps = (b.steps || [])
        .map(function (s, idx) {
          return (
            '<li class="evs-flow-step">' +
            '<span class="evs-flow-index">' + (idx + 1) + '</span>' +
            '<span class="evs-flow-body"><strong>' + inline(s.title || '') + '</strong>' +
            (s.text ? '<span class="evs-flow-text">' + inline(s.text) + '</span>' : '') +
            '</span></li>'
          );
        })
        .join('');
      return (
        '<div class="evs-figure evs-figure--wide"' + attr('data-block-id', b.id) + '>' +
        '<ol class="evs-flow ' + dir + '">' + steps + '</ol>' +
        caption(b.caption) +
        '</div>'
      );
    },

    component: function (b, ctx) {
      var comp = ctx && ctx.components ? ctx.components[b.componentId] : null;
      var height = Number(b.height) || (comp && comp.defaultSize && comp.defaultSize.h) || 620;
      if (!comp) {
        return (
          '<figure class="evs-figure evs-figure--wide"' + attr('data-block-id', b.id) + '>' +
          '<div class="evs-component-missing">组件 <code>' + escapeHtml(b.componentId || '未指定') + '</code> 未在组件库登记，无法加载。</div>' +
          caption(b.caption) +
          '</figure>'
        );
      }
      var params = b.params || {};
      var src = componentSrc(ctx, comp, params);
      return (
        '<figure class="evs-figure evs-figure--bleed evs-figure--component"' + attr('data-block-id', b.id) + '>' +
        '<div class="evs-component-head">' +
        '<span class="evs-component-badge">交互实验</span>' +
        '<span class="evs-component-name">' + escapeHtml(comp.zhName || comp.name) + ' · ' + escapeHtml(comp.name) + '</span>' +
        '<span class="evs-component-version">v' + escapeHtml(comp.version) + '</span>' +
        '</div>' +
        '<div class="evs-component-frame" style="--evs-component-h:' + height + 'px">' +
        '<iframe src="' + escapeAttr(src) + '" title="' + escapeAttr(comp.zhName || comp.name) + '" ' +
        'loading="lazy" referrerpolicy="no-referrer" data-component-id="' + escapeAttr(comp.id) + '" ' +
        'data-instance-id="' + escapeAttr(b.instanceId || '') + '"></iframe>' +
        '<div class="evs-component-fallback" hidden>交互组件未能加载。可先阅读下方文字说明，或刷新页面重试。</div>' +
        '</div>' +
        caption(b.caption) +
        '</figure>'
      );
    },

    placeholder: function (b, ctx) {
      return (
        '<figure class="evs-figure evs-figure--wide evs-placeholder"' + attr('data-block-id', b.id) + '>' +
        '<div class="evs-placeholder-frame">' +
        (b.image
          ? '<img src="' + escapeAttr(assetUrl(ctx, b.image)) + '" alt="' + escapeAttr(b.alt || '') + '" loading="lazy">'
          : '<div class="evs-placeholder-plain">' + iconSvg('target') + '</div>') +
        '<div class="evs-placeholder-tag">' + escapeHtml(b.badge || '交互实验待开发') + '</div>' +
        '</div>' +
        (b.title ? '<div class="evs-placeholder-meta"><strong>' + inline(b.title) + '</strong><span>' + inline(b.text || '') + '</span></div>' : caption(b.text)) +
        '</figure>'
      );
    },

    /**
     * 图片热点：一张工程图 + 若干可悬停/点击的标注点。
     * 交互由 runtime/reader.js 增强；即使脚本不可用，图下方的编号图例仍是完整的静态说明。
     */
    hotspot: function (b, ctx) {
      var markers = b.markers || [];
      var mode = b.mode === 'click' ? 'click' : 'hover';
      var dots = markers
        .map(function (m, i) {
          var x = Math.max(0, Math.min(100, Number(m.x) || 0));
          var y = Math.max(0, Math.min(100, Number(m.y) || 0));
          return (
            '<button type="button" class="evs-hotspot-dot" data-hotspot-index="' + i + '" ' +
            'style="left:' + x + '%;top:' + y + '%" ' +
            'data-title="' + escapeAttr(m.title || '') + '" data-text="' + escapeAttr(m.text || '') + '" ' +
            'aria-label="' + escapeAttr(i + 1 + '. ' + (m.title || '标注')) + '" aria-expanded="false">' +
            '<span class="evs-hotspot-num">' + (i + 1) + '</span>' +
            '<span class="evs-hotspot-ring" aria-hidden="true"></span>' +
            '</button>'
          );
        })
        .join('');

      var legend = markers
        .map(function (m, i) {
          return (
            '<li><button type="button" class="evs-hotspot-legend-btn" data-hotspot-index="' + i + '">' +
            '<span class="evs-hotspot-num">' + (i + 1) + '</span>' +
            '<span class="evs-hotspot-legend-text"><strong>' + inline(m.title || '') + '</strong>' +
            (m.text ? '<span class="evs-hotspot-text">' + inline(m.text) + '</span>' : '') +
            '</span></button></li>'
          );
        })
        .join('');

      return (
        '<figure class="evs-figure evs-figure--' + (b.width || 'full') + ' evs-hotspot-figure"' + attr('data-block-id', b.id) + '>' +
        '<div class="evs-hotspot" data-hotspot data-mode="' + mode + '">' +
        '<img src="' + escapeAttr(assetUrl(ctx, b.src)) + '" alt="' + escapeAttr(b.alt || '') + '" loading="lazy" decoding="async">' +
        '<div class="evs-hotspot-layer">' + dots + '</div>' +
        '<div class="evs-hotspot-card" data-hotspot-card hidden></div>' +
        (b.autoTour ? '<button type="button" class="evs-hotspot-tour" data-hotspot-tour aria-pressed="false">自动巡览</button>' : '') +
        '</div>' +
        caption(b.caption) +
        (markers.length
          ? '<ol class="evs-hotspot-legend" aria-label="标注点说明">' + legend + '</ol>'
          : '<div class="evs-hotspot-empty">这张图还没有标注热点。在编辑器右侧「热点标注」里添加，或直接在画布上拖动圆点。</div>') +
        '</figure>'
      );
    },

    divider: function (b) {
      return '<hr class="evs-divider"' + attr('data-block-id', b.id) + '>';
    },
  };

  function renderBlock(block, ctx) {
    if (!block || !block.type) return '';
    var fn = renderers[block.type];
    if (!fn) {
      return '<p class="evs-p evs-unknown">未知内容块类型：' + escapeHtml(block.type) + '</p>';
    }
    return fn(block, ctx || {});
  }

  function renderBlocks(blocks, ctx) {
    return (blocks || []).map(function (b) { return renderBlock(b, ctx); }).join('\n');
  }

  /** 从内容块里抽出二级/三级标题，供目录与页面内导航使用 */
  function outline(blocks) {
    return (blocks || [])
      .filter(function (b) { return b.type === 'heading' && Number(b.level) <= 3; })
      .map(function (b) {
        return { id: 'h-' + b.id, level: Number(b.level) || 2, text: String(b.text || '').replace(/[*`$[\]]/g, '') };
      });
  }

  return {
    escapeHtml: escapeHtml,
    inline: inline,
    mathToHtml: mathToHtml,
    iconSvg: iconSvg,
    renderBlock: renderBlock,
    renderBlocks: renderBlocks,
    outline: outline,
    renderers: renderers,
  };
});
