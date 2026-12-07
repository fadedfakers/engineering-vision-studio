/* ==========================================================================
   image-pixel-lab/app.js — 「图像像素实验」组件逻辑（classic script，零依赖）

   参数（与 component-library/registry.json 一致）：
     image      select   steel-frame | crack | target
     zoom       range    2 – 16，step 1
     showGrid   boolean  放大镜像素网格
     showValues boolean  放大镜灰度数值

   影像来自 shared/images.js 内嵌的 data URI，因此 file:// 下也能读像素。
   ========================================================================== */
(function () {
  'use strict';

  var COMPONENT_ID = 'image-pixel-lab';
  var VERSION = '0.1.0';

  var DEFAULTS = { image: 'steel-frame', zoom: 8, showGrid: true, showValues: true };
  var IMAGE_KEYS = ['steel-frame', 'crack', 'target'];

  /* 切换影像时的默认观察点：选在细节最值得看的位置（不超出影像范围）
     · steel-frame：下部构架边缘，8×8 邻域里灰度从 29 跳到 157，格子里的数字差别明显；
     · crack：裂缝边缘，灰度从 51 平滑过渡到 144，不是一条锐利的分割线；
     · target：靶标黑白格交界，灰度阶梯是 33 / 140 / 247，对比强烈的"硬边"。 */
  var DEFAULT_SAMPLE = {
    'steel-frame': { x: 204, y: 266 },
    crack: { x: 245, y: 225 },
    target: { x: 201, y: 150 }
  };

  var LOUPE_SIZE = 240; /* 放大镜画布边长（CSS px），落在 220–260 之间 */
  var LOUPE_MIN_CELL = 19; /* 像素格窄于此值（px）时三位数写不下，自动隐藏数值 */
  var HIST_HEIGHT = 96; /* 直方图画布高度（CSS px） */
  var MONO = 'ui-monospace, "SFMono-Regular", Consolas, "Courier New", monospace';

  var IMAGES =
    typeof window !== 'undefined' && window.EVS_IMAGES && typeof window.EVS_IMAGES === 'object'
      ? window.EVS_IMAGES
      : null;

  var state = {
    imageKey: DEFAULTS.image,
    loadedKey: '',
    img: null,
    data: null, /* Uint8ClampedArray，RGBA 顺序 */
    w: 0,
    h: 0,
    hist: null, /* Int32Array(256)，灰度直方图 */
    histPeak: 1,
    sample: { x: 0, y: 0 },
    zoom: DEFAULTS.zoom,
    showGrid: DEFAULTS.showGrid,
    showValues: DEFAULTS.showValues,
    dragging: false,
    loading: false,
    error: ''
  };

  var el = {};
  var app = null;
  var lastNotifiedHeight = -1;
  var resizeRaf = 0;

  /* ------------------------------------------------------------------ 工具 */

  function byId(id) {
    return document.getElementById(id);
  }

  function clampInt(value, lo, hi, fallback) {
    var n = Math.round(Number(value));
    if (!isFinite(n)) n = fallback;
    if (n < lo) n = lo;
    if (n > hi) n = hi;
    return n;
  }

  function grayOf(r, g, b) {
    return Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }

  function pad2(n) {
    var s = n.toString(16).toUpperCase();
    return s.length < 2 ? '0' + s : s;
  }

  function hexOf(r, g, b) {
    return '#' + pad2(r) + pad2(g) + pad2(b);
  }

  function formatCount(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  function toBool(value, fallback) {
    if (value === true || value === 'true' || value === 1 || value === '1') return true;
    if (value === false || value === 'false' || value === 0 || value === '0') return false;
    return fallback;
  }

  function dprOf() {
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    if (!isFinite(dpr) || dpr <= 0) dpr = 1;
    return Math.min(dpr, 2);
  }

  /** 把画布按 CSS 尺寸 × DPR 重新铺设，返回已按 CSS 像素建立坐标系的 2D 上下文 */
  function fitCanvas(canvas, cssW, cssH) {
    var dpr = dprOf();
    var bw = Math.max(1, Math.round(cssW * dpr));
    var bh = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    var cssWStr = cssW + 'px';
    var cssHStr = cssH + 'px';
    if (canvas.style.width !== cssWStr) canvas.style.width = cssWStr;
    if (canvas.style.height !== cssHStr) canvas.style.height = cssHStr;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function imageMeta(key) {
    if (!IMAGES) return null;
    var meta = IMAGES[key];
    return meta && meta.data ? meta : null;
  }

  function metaLabel(key) {
    var meta = imageMeta(key);
    if (meta && meta.label) return String(meta.label);
    return '示例影像';
  }

  /** 当前采样像素的 RGB；没有数据时返回 null */
  function currentPixel() {
    if (!state.data) return null;
    var x = state.sample.x;
    var y = state.sample.y;
    if (x < 0 || y < 0 || x >= state.w || y >= state.h) return null;
    var o = (y * state.w + x) * 4;
    return { r: state.data[o], g: state.data[o + 1], b: state.data[o + 2] };
  }

  function currentGray() {
    var px = currentPixel();
    return px ? grayOf(px.r, px.g, px.b) : null;
  }

  /* -------------------------------------------------------------- 数据加载 */

  function buildHistogram() {
    var hist = new Int32Array(256);
    var data = state.data;
    var total = state.w * state.h;
    for (var i = 0; i < total; i++) {
      var o = i * 4;
      hist[Math.round(0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2])] += 1;
    }
    var peak = 1;
    for (var g = 0; g < 256; g++) if (hist[g] > peak) peak = hist[g];
    state.hist = hist;
    state.histPeak = peak;
  }

  function centerSample() {
    if (!state.data) return;
    var def = DEFAULT_SAMPLE[state.imageKey];
    var x = Math.floor(state.w / 2);
    var y = Math.floor(state.h / 2);
    if (def && typeof def.x === 'number' && typeof def.y === 'number') {
      x = def.x;
      y = def.y;
    }
    state.sample.x = clampInt(x, 0, state.w - 1, 0);
    state.sample.y = clampInt(y, 0, state.h - 1, 0);
  }

  function loadImage(key) {
    var meta = imageMeta(key);
    if (!meta) {
      state.loading = false;
      showFallback('影像「' + key + '」没有可用的像素数据，请选择 steel-frame / crack / target，或点击「恢复默认」。');
      drawAll();
      return;
    }
    state.loading = true;
    var img = new Image();
    img.onload = function () {
      try {
        var w = img.naturalWidth || meta.width || 0;
        var h = img.naturalHeight || meta.height || 0;
        if (!w || !h) throw new Error('影像尺寸无效');
        var off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        var octx = off.getContext('2d');
        if (!octx) throw new Error('无法创建离屏画布');
        octx.drawImage(img, 0, 0);
        var pixels = octx.getImageData(0, 0, w, h).data;

        state.img = img;
        state.data = pixels;
        state.w = w;
        state.h = h;
        state.loadedKey = key;
        state.loading = false;
        state.error = '';
        buildHistogram();
        centerSample();
        hideFallback();
        drawAll();
      } catch (err) {
        state.loading = false;
        state.data = null;
        state.img = null;
        showFallback('无法读取影像像素：' + (err && err.message ? err.message : err));
        drawAll();
      }
    };
    img.onerror = function () {
      state.loading = false;
      state.data = null;
      state.img = null;
      showFallback('示例影像加载失败，请点击「恢复默认」重试。');
      drawAll();
    };
    img.src = meta.data;
  }

  /* ------------------------------------------------------------ 参数与同步 */

  function applyParams(params) {
    var p = params || {};
    var key = p.image === undefined || p.image === null ? DEFAULTS.image : String(p.image);
    if (!imageMeta(key)) key = imageMeta(DEFAULTS.image) ? DEFAULTS.image : IMAGE_KEYS[0];

    var imageChanged = key !== state.imageKey || state.loadedKey !== key;
    state.imageKey = key;
    state.zoom = clampInt(p.zoom, 2, 16, DEFAULTS.zoom);
    state.showGrid = toBool(p.showGrid, DEFAULTS.showGrid);
    state.showValues = toBool(p.showValues, DEFAULTS.showValues);

    syncControls();
    updateChip();

    if (!IMAGES) {
      showFallback(
        '未找到示例影像数据（component-library/shared/images.js）。请先运行 node tools/make-images.mjs 生成影像后再打开。'
      );
      drawAll();
      return;
    }

    if (!imageMeta(state.imageKey)) {
      showFallback('影像「' + state.imageKey + '」缺少像素数据，请选择 steel-frame / crack / target。');
      drawAll();
      return;
    }

    hideFallback();
    if (imageChanged || !state.data) loadImage(state.imageKey);
    else drawAll();
  }

  function syncControls() {
    if (el.image && el.image.value !== state.imageKey) el.image.value = state.imageKey;
    if (el.zoom && String(el.zoom.value) !== String(state.zoom)) el.zoom.value = String(state.zoom);
    if (el.zoomVal) el.zoomVal.textContent = '×' + state.zoom;
    if (el.grid) el.grid.checked = state.showGrid;
    if (el.values) el.values.checked = state.showValues;
  }

  function updateChip() {
    if (!el.chip) return;
    var meta = imageMeta(state.imageKey);
    var w = meta ? meta.width : 0;
    var h = meta ? meta.height : 0;
    el.chip.textContent = meta ? metaLabel(state.imageKey) + ' · ' + w + '×' + h : '示例影像不可用';
  }

  function showFallback(message) {
    state.error = String(message || '');
    if (el.fallback) {
      el.fallback.textContent = state.error;
      el.fallback.hidden = false;
    }
    if (el.empty) {
      el.empty.hidden = false;
    }
  }

  function hideFallback() {
    state.error = '';
    if (el.fallback) {
      el.fallback.hidden = true;
      el.fallback.textContent = '';
    }
    if (el.empty) el.empty.hidden = true;
  }

  /* ------------------------------------------------------------ 采样点操作 */

  function setSample(x, y) {
    if (!state.data) return;
    var nx = clampInt(x, 0, state.w - 1, state.sample.x);
    var ny = clampInt(y, 0, state.h - 1, state.sample.y);
    if (nx === state.sample.x && ny === state.sample.y) return;
    state.sample.x = nx;
    state.sample.y = ny;
    drawMain();
    drawLoupe();
    drawHistogram();
    updateReadout();
  }

  function sampleFromPointer(ev) {
    var canvas = el.canvas;
    if (!canvas || !state.data) return;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var x = Math.floor(((ev.clientX - rect.left) / rect.width) * state.w);
    var y = Math.floor(((ev.clientY - rect.top) / rect.height) * state.h);
    setSample(x, y);
  }

  function onKeyDown(ev) {
    if (!state.data) return;
    var step = ev.shiftKey ? 8 : 1;
    var dx = 0;
    var dy = 0;
    if (ev.key === 'ArrowLeft') dx = -step;
    else if (ev.key === 'ArrowRight') dx = step;
    else if (ev.key === 'ArrowUp') dy = -step;
    else if (ev.key === 'ArrowDown') dy = step;
    else if (ev.key === 'Home') {
      ev.preventDefault();
      setSample(0, 0);
      return;
    } else if (ev.key === 'End') {
      ev.preventDefault();
      setSample(state.w - 1, state.h - 1);
      return;
    } else {
      return;
    }
    ev.preventDefault();
    setSample(state.sample.x + dx, state.sample.y + dy);
  }

  /* ------------------------------------------------------------------ 绘制 */

  function drawMain() {
    var canvas = el.canvas;
    if (!canvas) return;
    var avail = el.stage ? el.stage.clientWidth : 0;
    if (!avail) return;
    var cssW;
    var cssH;
    if (state.data) {
      var scale = avail / state.w;
      if (scale > 2) scale = 2;
      cssW = Math.max(160, Math.round(state.w * scale));
      cssH = Math.max(90, Math.round(state.h * scale));
    } else {
      cssW = Math.round(avail);
      cssH = Math.max(120, Math.round(avail * 0.4));
    }
    var ctx = fitCanvas(canvas, cssW, cssH);
    if (!ctx) return;
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = '#eef1f5';
    ctx.fillRect(0, 0, cssW, cssH);

    if (!state.data || !state.img) {
      ctx.fillStyle = '#6b7785';
      ctx.font = '12px ' + MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.loading ? '正在加载示例影像…' : '示例影像未加载', cssW / 2, cssH / 2);
      return;
    }

    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(state.img, 0, 0, cssW, cssH);

    /* 1px 边框画在影像内侧，避免被舞台裁掉一条 */
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(27, 36, 48, 0.30)';
    ctx.strokeRect(0.5, 0.5, cssW - 1, cssH - 1);

    drawMarker(ctx, cssW, cssH);
  }

  function drawMarker(ctx, cssW, cssH) {
    var scale = cssW / state.w;
    var sx = state.sample.x;
    var sy = state.sample.y;
    var cx = (sx + 0.5) * scale;
    var cy = (sy + 0.5) * scale;

    ctx.save();
    /* 十字准星 */
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(31, 95, 139, 0.72)';
    ctx.beginPath();
    ctx.moveTo(Math.round(cx) + 0.5, 0);
    ctx.lineTo(Math.round(cx) + 0.5, cssH);
    ctx.moveTo(0, Math.round(cy) + 0.5);
    ctx.lineTo(cssW, Math.round(cy) + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    /* 被采样像素本体（缩放足够大时可见） */
    if (scale >= 2.5) {
      var pw = Math.max(1, Math.round(scale) - 1);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(31, 95, 139, 0.95)';
      ctx.strokeRect(Math.round(sx * scale) + 0.5, Math.round(sy * scale) + 0.5, pw, pw);
    }

    /* 高亮采样框（白边保证在任何底色上都可见） */
    var half = 7;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.strokeRect(cx - half, cy - half, half * 2, half * 2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#c4701a';
    ctx.strokeRect(cx - half, cy - half, half * 2, half * 2);
    ctx.restore();

    /* 坐标小标签 */
    ctx.font = '600 10px ' + MONO;
    var label = sx + ', ' + sy;
    var bw = ctx.measureText(label).width + 10;
    var bh = 15;
    var bx = cx + 11;
    var by = cy + 11;
    if (bx + bw > cssW - 3) bx = cx - 11 - bw;
    if (by + bh > cssH - 3) by = cy - 11 - bh;
    if (bx < 3) bx = 3;
    if (by < 3) by = 3;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.93)';
    roundRect(ctx, bx, by, bw, bh, 3);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(27, 36, 48, 0.25)';
    ctx.stroke();
    ctx.fillStyle = '#1b2430';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + 5, by + bh / 2 + 0.5);
  }

  function drawLoupe() {
    var canvas = el.loupe;
    if (!canvas) return;
    var size = LOUPE_SIZE;
    var ctx = fitCanvas(canvas, size, size);
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#eef1f5';
    ctx.fillRect(0, 0, size, size);

    if (!state.data) {
      ctx.fillStyle = '#6b7785';
      ctx.font = '12px ' + MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('暂无像素数据', size / 2, size / 2);
      updateLoupeCaption(false);
      return;
    }

    var z = state.zoom;
    var half = Math.floor(z / 2);
    var ox = state.sample.x - half;
    var oy = state.sample.y - half;
    var xs = [];
    var ys = [];
    var i;
    var j;
    for (i = 0; i <= z; i++) xs.push(Math.round((i * size) / z));
    for (j = 0; j <= z; j++) ys.push(Math.round((j * size) / z));

    /* 像素方格 */
    var data = state.data;
    var w = state.w;
    var h = state.h;
    for (j = 0; j < z; j++) {
      for (i = 0; i < z; i++) {
        var ix = ox + i;
        var iy = oy + j;
        if (ix < 0 || iy < 0 || ix >= w || iy >= h) {
          ctx.fillStyle = '#dfe4ea';
        } else {
          var o = (iy * w + ix) * 4;
          ctx.fillStyle = 'rgb(' + data[o] + ',' + data[o + 1] + ',' + data[o + 2] + ')';
        }
        ctx.fillRect(xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j]);
      }
    }

    /* 网格线：用中灰半透明，暗像素和亮像素上都看得见 */
    if (state.showGrid) {
      ctx.strokeStyle = 'rgba(122, 140, 158, 0.62)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (i = 1; i < z; i++) {
        ctx.moveTo(xs[i] + 0.5, 0);
        ctx.lineTo(xs[i] + 0.5, size);
      }
      for (j = 1; j < z; j++) {
        ctx.moveTo(0, ys[j] + 0.5);
        ctx.lineTo(size, ys[j] + 0.5);
      }
      ctx.stroke();
    }

    /* 每格中心写灰度值（格太窄时自动隐藏） */
    var cell = size / z;
    var showVals = state.showValues && cell >= LOUPE_MIN_CELL;
    if (showVals) {
      ctx.font = '600 9.5px ' + MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (j = 0; j < z; j++) {
        for (i = 0; i < z; i++) {
          var vx = ox + i;
          var vy = oy + j;
          if (vx < 0 || vy < 0 || vx >= w || vy >= h) continue;
          var vo = (vy * w + vx) * 4;
          var gray = grayOf(data[vo], data[vo + 1], data[vo + 2]);
          ctx.fillStyle = gray >= 140 ? 'rgba(20, 28, 38, 0.92)' : 'rgba(255, 255, 255, 0.95)';
          ctx.fillText(String(gray), (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2 + 0.5);
        }
      }
    }

    /* 中心像素（即被采样像素）描边：白底 + 品牌橙，保证任何灰度上都醒目 */
    var boxW = xs[half + 1] - xs[half] - 3;
    var boxH = ys[half + 1] - ys[half] - 3;
    var bx = xs[half] + 1.5;
    var by = ys[half] + 1.5;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.strokeRect(bx, by, boxW, boxH);
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = '#c4701a';
    ctx.strokeRect(bx, by, boxW, boxH);

    /* 外框 */
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(27, 36, 48, 0.32)';
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);

    updateLoupeCaption(showVals);
  }

  function updateLoupeCaption(showVals) {
    var z = state.zoom;
    if (el.loupeCap) {
      el.loupeCap.textContent = '放大 ×' + z + ' · 覆盖 ' + z + '×' + z + ' 像素';
    }
    if (!el.loupeHint) return;
    if (!state.data) {
      el.loupeHint.hidden = false;
      el.loupeHint.textContent = '暂无像素数据。';
      return;
    }
    if (!state.showValues) {
      el.loupeHint.hidden = false;
      el.loupeHint.textContent = '像素数值已关闭，勾选「显示像素数值」可查看灰度值。';
      return;
    }
    if (!showVals) {
      var cell = Math.round(LOUPE_SIZE / z);
      el.loupeHint.hidden = false;
      el.loupeHint.textContent =
        '放大倍数较大，像素格仅 ' + cell + ' px 宽，灰度数值已隐藏（调低放大倍数即可显示）。';
      return;
    }
    el.loupeHint.hidden = true;
    el.loupeHint.textContent = '';
  }

  function drawHistogram() {
    var canvas = el.hist;
    if (!canvas) return;
    var wrap = el.histWrap || canvas.parentElement;
    var avail = wrap ? wrap.clientWidth : 0;
    if (!avail) return;
    var cssW = Math.max(120, Math.round(avail));
    var cssH = HIST_HEIGHT;
    var ctx = fitCanvas(canvas, cssW, cssH);
    if (!ctx) return;
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = '#fbfcfd';
    ctx.fillRect(0, 0, cssW, cssH);

    var padL = 3;
    var padR = 3;
    var padT = 9;
    var padB = 15;
    var plotW = cssW - padL - padR;
    var plotH = cssH - padT - padB;

    /* 基线 */
    ctx.strokeStyle = 'rgba(27, 36, 48, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH + 0.5);
    ctx.lineTo(padL + plotW, padT + plotH + 0.5);
    ctx.stroke();

    if (!state.hist) {
      ctx.fillStyle = '#6b7785';
      ctx.font = '11px ' + MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('暂无数据', cssW / 2, padT + plotH / 2);
      updateHistCaption();
      return;
    }

    /* 256 级柱状图，柱高按平方根压缩，低矮的分布也能看见 */
    var peak = state.histPeak || 1;
    var barW = plotW / 256;
    ctx.fillStyle = 'rgba(31, 95, 139, 0.85)';
    for (var i = 0; i < 256; i++) {
      var count = state.hist[i];
      if (!count) continue;
      var barH = Math.sqrt(count / peak) * plotH;
      ctx.fillRect(padL + i * barW, padT + plotH - barH, Math.max(barW, 0.9), barH);
    }

    /* 当前采样像素的灰度位置 */
    var gray = currentGray();
    if (gray !== null) {
      var gx = padL + ((gray + 0.5) / 256) * plotW;
      ctx.strokeStyle = '#c4701a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gx, padT - 3);
      ctx.lineTo(gx, padT + plotH + 1);
      ctx.stroke();
      ctx.fillStyle = '#c4701a';
      ctx.beginPath();
      ctx.moveTo(gx - 4, padT - 8);
      ctx.lineTo(gx + 4, padT - 8);
      ctx.lineTo(gx, padT - 2.5);
      ctx.closePath();
      ctx.fill();
    }

    /* 轴标注 */
    ctx.fillStyle = '#6b7785';
    ctx.font = '9.5px ' + MONO;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText('0', padL, cssH - 3);
    ctx.textAlign = 'center';
    ctx.fillText('128', padL + plotW / 2, cssH - 3);
    ctx.textAlign = 'right';
    ctx.fillText('255', padL + plotW, cssH - 3);

    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(27, 36, 48, 0.18)';
    ctx.strokeRect(0.5, 0.5, cssW - 1, cssH - 1);

    updateHistCaption();
  }

  function updateHistCaption() {
    if (!el.histCap) return;
    var gray = currentGray();
    if (gray === null) {
      el.histCap.textContent = '竖线：当前灰度 —';
      return;
    }
    el.histCap.textContent = '竖线：当前灰度 ' + gray + ' · 柱高按平方根压缩';
  }

  function updateReadout() {
    var px = currentPixel();
    var meta = imageMeta(state.imageKey);
    var w = state.data ? state.w : meta ? meta.width : 0;
    var h = state.data ? state.h : meta ? meta.height : 0;

    if (!px) {
      setText(el.coord, '—');
      setText(el.r, '—');
      setText(el.g, '—');
      setText(el.b, '—');
      setText(el.gray, '—');
      setText(el.hex, '—');
      if (el.swatch) el.swatch.style.background = 'var(--evs-panel-2)';
      setText(el.size, w && h ? '该影像共 ' + w + ' × ' + h + ' = ' + formatCount(w * h) + ' 像素' : '该影像共 — × — = — 像素');
      return;
    }

    var gray = grayOf(px.r, px.g, px.b);
    setText(el.coord, '(' + state.sample.x + ', ' + state.sample.y + ')');
    setText(el.r, String(px.r));
    setText(el.g, String(px.g));
    setText(el.b, String(px.b));
    setText(el.gray, String(gray));
    setText(el.hex, hexOf(px.r, px.g, px.b));
    if (el.swatch) el.swatch.style.background = 'rgb(' + px.r + ',' + px.g + ',' + px.b + ')';
    setText(el.size, '该影像共 ' + w + ' × ' + h + ' = ' + formatCount(w * h) + ' 像素');

    if (el.jumpX && document.activeElement !== el.jumpX) el.jumpX.value = String(state.sample.x);
    if (el.jumpY && document.activeElement !== el.jumpY) el.jumpY.value = String(state.sample.y);
  }

  function setText(node, value) {
    if (node) node.textContent = value;
  }

  function drawAll() {
    drawMain();
    drawLoupe();
    drawHistogram();
    updateReadout();
    scheduleResize();
  }

  /* ------------------------------------------------------------ 尺寸与消息 */

  function scheduleResize() {
    if (typeof requestAnimationFrame !== 'function') return;
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(function () {
      resizeRaf = 0;
      var height = Math.round(document.documentElement.scrollHeight || 0);
      if (!height || height === lastNotifiedHeight) return;
      lastNotifiedHeight = height;
      if (app && typeof app.resize === 'function') app.resize(height);
    });
  }

  function resetAll() {
    if (app && typeof app.setParams === 'function') app.setParams(DEFAULTS);
    else applyParams(DEFAULTS);
    centerSample();
    drawAll();
  }

  /* ------------------------------------------------------------------ 初始化 */

  function bindEvents() {
    var canvas = el.canvas;
    if (canvas) {
      canvas.addEventListener('pointerdown', function (ev) {
        if (!state.data) return;
        state.dragging = true;
        try {
          canvas.setPointerCapture(ev.pointerId);
        } catch (err) {
          /* 指针捕获不可用时退化为普通移动采样 */
        }
        sampleFromPointer(ev);
        try {
          canvas.focus({ preventScroll: true });
        } catch (err) {
          canvas.focus();
        }
        ev.preventDefault();
      });
      canvas.addEventListener('pointermove', function (ev) {
        if (!state.data) return;
        sampleFromPointer(ev);
      });
      canvas.addEventListener('pointerup', function (ev) {
        state.dragging = false;
        try {
          canvas.releasePointerCapture(ev.pointerId);
        } catch (err) {
          /* ignore */
        }
      });
      canvas.addEventListener('pointercancel', function () {
        state.dragging = false;
      });
      canvas.addEventListener('keydown', onKeyDown);
    }

    if (el.image) {
      el.image.addEventListener('change', function () {
        if (app) app.setParam('image', el.image.value);
        else applyParams({ image: el.image.value, zoom: state.zoom, showGrid: state.showGrid, showValues: state.showValues });
      });
    }

    if (el.zoom) {
      el.zoom.addEventListener('input', function () {
        var value = clampInt(el.zoom.value, 2, 16, DEFAULTS.zoom);
        if (el.zoomVal) el.zoomVal.textContent = '×' + value;
        if (app) app.setParam('zoom', value);
        else {
          state.zoom = value;
          drawAll();
        }
      });
    }

    if (el.grid) {
      el.grid.addEventListener('change', function () {
        if (app) app.setParam('showGrid', el.grid.checked);
        else {
          state.showGrid = el.grid.checked;
          drawAll();
        }
      });
    }

    if (el.values) {
      el.values.addEventListener('change', function () {
        if (app) app.setParam('showValues', el.values.checked);
        else {
          state.showValues = el.values.checked;
          drawAll();
        }
      });
    }

    var resetButtons = document.querySelectorAll('[data-ipl-reset]');
    for (var i = 0; i < resetButtons.length; i++) {
      resetButtons[i].addEventListener('click', resetAll);
    }

    if (el.jumpX) {
      el.jumpX.addEventListener('change', function () {
        setSample(Number(el.jumpX.value), state.sample.y);
      });
    }
    if (el.jumpY) {
      el.jumpY.addEventListener('change', function () {
        setSample(state.sample.x, Number(el.jumpY.value));
      });
    }

    if (typeof window.ResizeObserver === 'function') {
      var ro = new window.ResizeObserver(function () {
        drawMain();
        drawHistogram();
        scheduleResize();
      });
      if (el.stage) ro.observe(el.stage);
      if (el.histWrap) ro.observe(el.histWrap);
    } else {
      window.addEventListener('resize', function () {
        drawMain();
        drawHistogram();
        scheduleResize();
      });
    }

    /* theme.js 已处理 evs:reset（按 URL 参数重放），这里再回到注册表默认值并复位采样点 */
    window.addEventListener('message', function (event) {
      var data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'evs:reset') {
        if (app && typeof app.setParams === 'function') app.setParams(DEFAULTS);
        centerSample();
        syncControls();
        drawAll();
      }
    });
  }

  function collectElements() {
    el.stage = byId('iplStage');
    el.canvas = byId('iplCanvas');
    el.empty = byId('iplEmpty');
    el.chip = byId('iplChip');
    el.image = byId('iplImage');
    el.zoom = byId('iplZoom');
    el.zoomVal = byId('iplZoomVal');
    el.grid = byId('iplGrid');
    el.values = byId('iplValues');
    el.loupe = byId('iplLoupe');
    el.loupeCap = byId('iplLoupeCap');
    el.loupeHint = byId('iplLoupeHint');
    el.hist = byId('iplHist');
    el.histWrap = byId('iplHistWrap');
    el.histCap = byId('iplHistCap');
    el.coord = byId('iplCoord');
    el.r = byId('iplR');
    el.g = byId('iplG');
    el.b = byId('iplB');
    el.gray = byId('iplGray');
    el.hex = byId('iplHex');
    el.swatch = byId('iplSwatch');
    el.size = byId('iplSize');
    el.jumpX = byId('iplJumpX');
    el.jumpY = byId('iplJumpY');
    el.fallback = byId('iplFallback');
  }

  function getSample() {
    var px = currentPixel() || { r: 0, g: 0, b: 0 };
    return {
      x: state.sample.x,
      y: state.sample.y,
      r: px.r,
      g: px.g,
      b: px.b,
      gray: grayOf(px.r, px.g, px.b),
      image: state.imageKey,
      zoom: state.zoom
    };
  }

  function init() {
    collectElements();
    bindEvents();

    /* 调试钩子：自测脚本与编辑器验收使用 */
    window.__pixelLab = {
      getSample: getSample,
      sampleAt: function (x, y) {
        if (state.data) setSample(Number(x), Number(y));
        return getSample();
      }
    };

    if (window.EVSComp && typeof window.EVSComp.start === 'function') {
      app = window.EVSComp.start({
        componentId: COMPONENT_ID,
        version: VERSION,
        defaults: DEFAULTS,
        apply: applyParams
      });
    } else {
      /* 缺少共享运行时也要能读：按默认参数渲染，并给出降级提示 */
      applyParams(DEFAULTS);
      showFallback('未加载共享运行时 shared/theme.js，组件处于降级模式（参数与消息协议不可用）。');
    }

    /* 首次布局（apply 之前先画一帧，避免空白） */
    drawAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
