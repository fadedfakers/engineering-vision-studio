/**
 * app.js — CameraModel（针孔相机成像）
 *
 * 零依赖 classic script：
 *  - 参数与消息协议统一走 shared/theme.js 的 EVSComp.start(...)
 *  - 所有数值只由 compute() 计算，图形与读数共用同一套结果
 *  - 调试钩子：window.__cameraModel = { compute: function (params) { ... } }
 */
(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  /* 视场角按 APS-C 传感器计算（组件内唯一的传感器假设） */
  var SENSOR = { name: 'APS-C', w: 23.5, h: 15.6 };

  /* 与 component-library/registry.json 中 camera-model.params 完全一致 */
  var DEFAULTS = {
    focal: 35,
    pixelPitch: 3.45,
    distance: 4000,
    objectHeight: 1200,
    showRays: true
  };

  var META = {
    focal: { min: 8, max: 120, step: 1, digits: 0 },
    pixelPitch: { min: 1.4, max: 9, step: 0.05, digits: 2 },
    distance: { min: 500, max: 20000, step: 100, digits: 0 },
    objectHeight: { min: 100, max: 4000, step: 50, digits: 0 }
  };

  var NUM_KEYS = ['focal', 'pixelPitch', 'distance', 'objectHeight'];

  var LABELS = {
    focal: '焦距 f',
    pixelPitch: '像元尺寸',
    distance: '物距 Z',
    objectHeight: '目标高度 h'
  };

  /* ---------------- 数值工具 ---------------- */

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function toNum(v, fallback) {
    var n = typeof v === 'number' ? v : Number(v);
    return isFinite(n) ? n : fallback;
  }

  function toBool(v, fallback) {
    if (v === true || v === false) return v;
    if (v === 'true' || v === 1 || v === '1') return true;
    if (v === 'false' || v === 0 || v === '0') return false;
    return fallback;
  }

  function roundTo(n, digits) {
    var p = Math.pow(10, digits);
    return Math.round(n * p) / p;
  }

  function fixed(n, digits) {
    return isFinite(n) ? Number(n).toFixed(digits) : '—';
  }

  function snap(v, step) {
    return roundTo(Math.round(v / step) * step, 6);
  }

  function normLin(v, lo, hi) {
    return clamp((v - lo) / (hi - lo), 0, 1);
  }

  function normLog(v, lo, hi) {
    return clamp(Math.log(v / lo) / Math.log(hi / lo), 0, 1);
  }

  /* ---------------- 参数归一 + 计算（唯一数据源） ---------------- */

  function normalize(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    var params = {};
    var clamped = [];
    for (var i = 0; i < NUM_KEYS.length; i++) {
      var key = NUM_KEYS[i];
      var meta = META[key];
      var value = toNum(src[key], DEFAULTS[key]);
      var safe = clamp(value, meta.min, meta.max);
      if (Math.abs(safe - value) > 1e-9) clamped.push(key);
      params[key] = safe;
    }
    params.showRays = toBool(src.showRays, DEFAULTS.showRays);
    return { params: params, clamped: clamped, badPack: !!src.__paramError };
  }

  /**
   * 针孔模型主计算。
   *   y′ = f·h / Z；px = y′ / 像元；GSD = 像元 · Z / f
   * 输入可只给部分参数（缺省用注册表默认值）。
   */
  function compute(raw) {
    var norm = normalize(raw);
    var p = norm.params;
    var f = p.focal;
    var Z = p.distance;
    var h = p.objectHeight;
    var pitchMm = p.pixelPitch / 1000;

    var imageHeightMm = (f * h) / Z;
    var imageHeightPx = imageHeightMm / pitchMm;
    var gsdMmPerPixel = (pitchMm * Z) / f;
    var fovHDeg = (2 * Math.atan(SENSOR.w / 2 / f) * 180) / Math.PI;
    var fovVDeg = (2 * Math.atan(SENSOR.h / 2 / f) * 180) / Math.PI;
    var sizeFrom300pxMm = 300 * gsdMmPerPixel;
    var sensorPxW = SENSOR.w / pitchMm;
    var sensorPxH = SENSOR.h / pitchMm;

    return {
      params: p,
      focal: f,
      pixelPitch: p.pixelPitch,
      distance: Z,
      objectHeight: h,
      showRays: p.showRays,
      pitchMm: pitchMm,
      imageHeightMm: imageHeightMm,
      imageHeightPx: imageHeightPx,
      gsdMmPerPixel: gsdMmPerPixel,
      fovHDeg: fovHDeg,
      fovVDeg: fovVDeg,
      sizeFrom300pxMm: sizeFrom300pxMm,
      sensor: {
        name: SENSOR.name,
        w: SENSOR.w,
        h: SENSOR.h,
        pxW: sensorPxW,
        pxH: sensorPxH
      },
      overflow: imageHeightPx > sensorPxH,
      underOnePixel: imageHeightPx < 1,
      clamped: norm.clamped,
      badPack: norm.badPack,
      rounded: {
        imageHeightMm: roundTo(imageHeightMm, 2),
        imageHeightPx: roundTo(imageHeightPx, 2),
        gsdMmPerPixel: roundTo(gsdMmPerPixel, 3),
        fovHDeg: roundTo(fovHDeg, 1),
        fovVDeg: roundTo(fovVDeg, 1),
        sizeFrom300pxMm: roundTo(sizeFrom300pxMm, 3)
      },
      display: {
        imageHeightMm: fixed(imageHeightMm, 2),
        imageHeightPx: fixed(imageHeightPx, 1),
        gsdMmPerPixel: fixed(gsdMmPerPixel, 3),
        fovHDeg: fixed(fovHDeg, 1),
        fovVDeg: fixed(fovVDeg, 1),
        sizeFrom300pxMm: fixed(sizeFrom300pxMm, 2),
        sensorPxW: fixed(sensorPxW, 0),
        sensorPxH: fixed(sensorPxH, 0),
        sensorUsage: fixed((imageHeightPx / sensorPxH) * 100, 0)
      }
    };
  }

  /* ---------------- SVG 工具 ---------------- */

  function svgEl(tag, attrs, text) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) {
          node.setAttribute(k, String(attrs[k]));
        }
      }
    }
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function add(parent, tag, attrs, text) {
    var node = svgEl(tag, attrs, text);
    parent.appendChild(node);
    return node;
  }

  function clearSvg(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function setViewBox(svg, w, h) {
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  }

  function boxWidth(el) {
    var r = el.getBoundingClientRect();
    return Math.max(240, Math.round(r.width) || 0);
  }

  function boxHeight(el) {
    var r = el.getBoundingClientRect();
    return Math.max(180, Math.round(r.height) || 0);
  }

  function text(parent, x, y, str, cls, anchor) {
    return add(
      parent,
      'text',
      { x: roundTo(x, 2), y: roundTo(y, 2), 'text-anchor': anchor || 'start', class: 'cm-halo ' + (cls || 'cm-label') },
      str
    );
  }

  function line(parent, x1, y1, x2, y2, cls) {
    return add(parent, 'line', {
      x1: roundTo(x1, 2),
      y1: roundTo(y1, 2),
      x2: roundTo(x2, 2),
      y2: roundTo(y2, 2),
      class: cls
    });
  }

  /* ---------------- 运行状态 ---------------- */

  var els = {};
  var app = null;
  var current = null; /* 最近一次 compute() 的结果 */
  var rayGeom = null; /* 光路图的几何上下文（拖动需要） */
  var pxGroupPx = 1; /* 像素视图“每格代表多少像素” */
  var drag = null;
  var resizeTimer = null;
  var observed = [];

  /* ---------------- 光路示意图 ---------------- */

  function rayDefs(svg) {
    var defs = add(svg, 'defs', {});
    function marker(id, path, refX) {
      var m = add(defs, 'marker', {
        id: id,
        viewBox: '0 0 9 6.4',
        refX: refX,
        refY: 3.2,
        markerWidth: 9,
        markerHeight: 6.4,
        markerUnits: 'userSpaceOnUse',
        orient: 'auto'
      });
      add(m, 'path', { d: path, class: 'cm-arrow-head' });
      return m;
    }
    function dimMarker(id, path, refX) {
      var m = add(defs, 'marker', {
        id: id,
        viewBox: '0 0 8 6',
        refX: refX,
        refY: 3,
        markerWidth: 8,
        markerHeight: 6,
        markerUnits: 'userSpaceOnUse',
        orient: 'auto'
      });
      add(m, 'path', { d: path, class: 'cm-dim-head' });
      return m;
    }
    marker('cm-ray-arrow', 'M0,0 L9,3.2 L0,6.4 z', 8.6);
    dimMarker('cm-dim-arrow', 'M0,0 L8,3 L0,6 z', 7.6);
    dimMarker('cm-dim-arrow-rev', 'M8,0 L0,3 L8,6 z', 0.4);
  }

  function renderRay(c) {
    var svg = els.raySvg;
    if (!svg) return;

    var prevFocus = null;
    if (document.activeElement && document.activeElement.getAttribute) {
      prevFocus = document.activeElement.getAttribute('data-focus-handle');
    }

    var W = boxWidth(els.rayWrap);
    var H = boxHeight(svg);
    setViewBox(svg, W, H);
    clearSvg(svg);
    rayDefs(svg);

    var axisY = Math.round(H * 0.52);
    var ox = Math.round(W * 0.3);
    var fN = normLog(c.focal, META.focal.min, META.focal.max);
    var fBar = clamp(W * (0.09 + 0.11 * fN), 44, W * 0.21);
    var zN = normLin(c.distance, META.distance.min, META.distance.max);
    var zBarMin = W * 0.3;
    var zBarMax = W * 0.53;
    var zBar = zBarMin + (zBarMax - zBarMin) * zN;
    var hN = normLin(c.objectHeight, META.objectHeight.min, META.objectHeight.max);
    var hBarMin = H * 0.09;
    var hBarMax = H * 0.38;
    var hBar = hBarMin + (hBarMax - hBarMin) * hN;

    var imagePlaneX = ox - fBar;
    var objectX = ox + zBar;
    var yVis = (fBar * hBar) / zBar; /* 与 fBar/hBar/zBar 同比例的相似三角形结果 */
    var ipHalf = H * 0.3;
    var fRow = axisY + H * 0.34;
    var zRow = axisY + H * 0.42;

    rayGeom = {
      W: W,
      H: H,
      ox: ox,
      axisY: axisY,
      fBar: fBar,
      zBar: zBar,
      zBarMin: zBarMin,
      zBarMax: zBarMax,
      hBarMin: hBarMin,
      hBarMax: hBarMax,
      objectX: objectX,
      imagePlaneX: imagePlaneX,
      mmPerPxH: (META.objectHeight.max - META.objectHeight.min) / (hBarMax - hBarMin),
      mmPerPxZ: (META.distance.max - META.distance.min) / (zBarMax - zBarMin)
    };

    /* 光轴 */
    line(svg, 6, axisY, W - 6, axisY, 'cm-axis');
    text(svg, 6, axisY + 15, '光轴', 'cm-label--muted');

    /* 像平面（竖直短线段）+ 引出线 */
    line(svg, imagePlaneX, axisY - ipHalf, imagePlaneX, axisY + ipHalf, 'cm-image-plane');
    line(svg, imagePlaneX, axisY - ipHalf, imagePlaneX, axisY - ipHalf - 6, 'cm-dim');
    text(svg, imagePlaneX, axisY - ipHalf - 10, '像平面', 'cm-label cm-label--strong', 'middle');

    /* 小孔 / 光心 O */
    line(svg, ox, axisY - 30, ox, axisY - 5, 'cm-aperture');
    line(svg, ox, axisY + 5, ox, axisY + 30, 'cm-aperture');
    add(svg, 'circle', { cx: ox, cy: axisY, r: 3.2, class: 'cm-aperture-dot' });
    text(svg, ox + 8, axisY + 17, '光心 O', 'cm-label cm-label--strong');

    /* 目标物（竖直标尺，底部落在光轴上） */
    var objTop = axisY - hBar;
    line(svg, objectX, axisY, objectX, objTop, 'cm-object');
    var ticks = Math.max(3, Math.min(8, Math.round(hBar / 14)));
    for (var t = 1; t < ticks; t++) {
      var ty = axisY - (hBar * t) / ticks;
      line(svg, objectX - 6, ty, objectX + 6, ty, 'cm-object-tick');
    }
    line(svg, objectX - 10, axisY, objectX + 10, axisY, 'cm-object');
    line(svg, objectX - 9, objTop, objectX + 9, objTop, 'cm-object');

    /* h 尺寸线 */
    line(svg, objectX + 15, axisY, objectX + 15, objTop, 'cm-dim');
    line(svg, objectX + 11, axisY, objectX + 19, axisY, 'cm-dim');
    line(svg, objectX + 11, objTop, objectX + 19, objTop, 'cm-dim');
    text(svg, objectX + 22, axisY - hBar / 2 + 4, 'h = ' + fixed(c.objectHeight, 0) + ' mm', 'cm-label--mono');

    /* 光线：目标顶部 -> 光心 -> 像平面 */
    var imgTipY = axisY + yVis;
    if (c.showRays) {
      var midX = (objectX + imagePlaneX) / 2;
      var midY = (objTop + imgTipY) / 2;
      add(svg, 'path', {
        d:
          'M' +
          roundTo(objectX, 2) +
          ',' +
          roundTo(objTop, 2) +
          ' L' +
          roundTo(midX, 2) +
          ',' +
          roundTo(midY, 2),
        class: 'cm-ray',
        'marker-end': 'url(#cm-ray-arrow)'
      });
      add(svg, 'path', {
        d: 'M' + roundTo(midX, 2) + ',' + roundTo(midY, 2) + ' L' + roundTo(imagePlaneX, 2) + ',' + roundTo(imgTipY, 2),
        class: 'cm-ray'
      });
      /* 底部点沿光轴到像平面 */
      var axMidX = (objectX + imagePlaneX) / 2;
      line(svg, objectX, axisY, imagePlaneX, axisY, 'cm-ray-axis');
      add(svg, 'path', {
        d: 'M' + roundTo(axMidX, 2) + ',' + axisY + ' L' + roundTo(axMidX - 1, 2) + ',' + axisY,
        class: 'cm-ray',
        'marker-end': 'url(#cm-ray-arrow)'
      });
    }

    /* 倒立的像（像高 y′） */
    var imgLen = Math.max(yVis, 2.5);
    line(svg, imagePlaneX, axisY, imagePlaneX, axisY + imgLen, 'cm-image');
    line(svg, imagePlaneX - 4, axisY + imgLen, imagePlaneX + 4, axisY + imgLen, 'cm-image-cap');
    /* y′ 读数写在像平面上方（与像同一条竖线，避免压在光轴上） */
    var yLab = text(svg, imagePlaneX, axisY - 10, 'y′ = ' + fixed(c.imageHeightMm, 2) + ' mm', 'cm-label--mono', 'middle');
    var yLabW = 0;
    try {
      yLabW = yLab.getComputedTextLength();
    } catch (err) {
      yLabW = 0;
    }
    if (yLabW > 0) {
      yLab.setAttribute('x', String(roundTo(clamp(imagePlaneX, 8 + yLabW / 2, W - 8 - yLabW / 2), 2)));
    }

    /* f 尺寸线：像平面与光心之间 */
    line(svg, imagePlaneX, axisY + ipHalf, imagePlaneX, fRow, 'cm-dim-witness');
    line(svg, ox, axisY + 30, ox, zRow, 'cm-dim-witness');
    add(svg, 'line', {
      x1: roundTo(imagePlaneX + 1, 2),
      y1: roundTo(fRow, 2),
      x2: roundTo(ox - 1, 2),
      y2: roundTo(fRow, 2),
      class: 'cm-dim',
      'marker-start': 'url(#cm-dim-arrow-rev)',
      'marker-end': 'url(#cm-dim-arrow)'
    });
    text(svg, (imagePlaneX + ox) / 2, fRow - 6, 'f = ' + fixed(c.focal, 0) + ' mm', 'cm-label--mono', 'middle');

    /* Z 尺寸线：光心与目标之间 */
    line(svg, objectX, axisY, objectX, zRow, 'cm-dim-witness');
    add(svg, 'line', {
      x1: roundTo(ox + 1, 2),
      y1: roundTo(zRow, 2),
      x2: roundTo(objectX - 1, 2),
      y2: roundTo(zRow, 2),
      class: 'cm-dim',
      'marker-start': 'url(#cm-dim-arrow-rev)',
      'marker-end': 'url(#cm-dim-arrow)'
    });
    text(svg, (ox + objectX) / 2, zRow - 6, 'Z = ' + fixed(c.distance, 0) + ' mm', 'cm-label--mono', 'middle');

    /* 交互句柄：目标顶部圆点（改 h）+ 目标线（改 Z） */
    var gz = add(svg, 'g', {
      class: 'cm-handle is-dim',
      'data-focus-handle': 'distance',
      tabindex: '0',
      role: 'slider',
      'aria-label': '物距 Z（方向键左右微调）',
      'aria-valuemin': META.distance.min,
      'aria-valuemax': META.distance.max,
      'aria-valuenow': roundTo(c.distance, 0),
      'aria-valuetext': '物距 ' + fixed(c.distance, 0) + ' 毫米'
    });
    add(gz, 'rect', {
      x: roundTo(objectX - 14, 2),
      y: roundTo(objTop - 16, 2),
      width: 28,
      height: roundTo(hBar + 26, 2),
      class: 'cm-hit',
      'data-handle': 'distance'
    });
    add(gz, 'rect', { x: roundTo(objectX - 11, 2), y: roundTo(objTop - 11, 2), width: 22, height: roundTo(hBar + 16, 2), class: 'cm-handle-ring' });

    var gh = add(svg, 'g', {
      class: 'cm-handle is-height',
      'data-focus-handle': 'height',
      tabindex: '0',
      role: 'slider',
      'aria-label': '目标高度 h（方向键上下微调）',
      'aria-valuemin': META.objectHeight.min,
      'aria-valuemax': META.objectHeight.max,
      'aria-valuenow': roundTo(c.objectHeight, 0),
      'aria-valuetext': '目标高度 ' + fixed(c.objectHeight, 0) + ' 毫米'
    });
    add(gh, 'circle', { cx: roundTo(objectX, 2), cy: roundTo(objTop, 2), r: 15, class: 'cm-hit', 'data-handle': 'height' });
    add(gh, 'circle', { cx: roundTo(objectX, 2), cy: roundTo(objTop, 2), r: 13, class: 'cm-handle-ring' });
    add(gh, 'circle', { cx: roundTo(objectX, 2), cy: roundTo(objTop, 2), r: 6, class: 'cm-knob' });

    /* 示意图提示（避免被误读成等比） */
    text(svg, W - 8, H - 8, '示意，不按比例', 'cm-label--muted', 'end');

    if (prevFocus) {
      var again = svg.querySelector('[data-focus-handle="' + prevFocus + '"]');
      if (again) again.focus();
    }
  }

  /* ---------------- 像平面像素视图 ---------------- */

  function chooseGroup(sensorPxW, sensorPxH, frameW, frameH) {
    var candidates = [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];
    var best = 1;
    var bestScore = Infinity;
    for (var i = 0; i < candidates.length; i++) {
      var g = candidates[i];
      var cellW = frameW / (sensorPxW / g);
      var cellH = frameH / (sensorPxH / g);
      if (cellW < 4 || cellH < 4) continue;
      var score = Math.abs(cellW - 9) + Math.abs(cellH - 9);
      if (score < bestScore) {
        bestScore = score;
        best = g;
      }
    }
    return best;
  }

  function renderPixels(c) {
    var svg = els.pxSvg;
    if (!svg) return;

    var W = boxWidth(els.pxWrap);
    var H = boxHeight(svg);
    setViewBox(svg, W, H);
    clearSvg(svg);

    var narrow = W < 520;
    var pxW = c.sensor.pxW;
    var pxH = c.sensor.pxH;

    var frameX;
    var frameY;
    var frameH;
    var frameW;
    if (!narrow) {
      frameY = 26;
      frameH = Math.min(H - 26 - 20, 190);
      frameW = Math.round((frameH * SENSOR.w) / SENSOR.h);
      frameX = 14;
    } else {
      frameY = 22;
      frameH = Math.min(H - 22 - 215, 160);
      frameW = Math.round((frameH * SENSOR.w) / SENSOR.h);
      frameX = 12;
    }

    /* 传感器像面 + 聚合像素网格 */
    add(svg, 'rect', {
      x: frameX,
      y: frameY,
      width: frameW,
      height: frameH,
      class: 'cm-sensor-bg'
    });

    var g = chooseGroup(pxW, pxH, frameW, frameH);
    pxGroupPx = g;
    var cols = pxW / g;
    var rows = pxH / g;
    var cellW = frameW / cols;
    var cellH = frameH / rows;

    var grid = add(svg, 'g', {});
    var i;
    for (i = 1; i < cols; i++) {
      var gx = frameX + i * cellW;
      line(grid, gx, frameY + 0.5, gx, frameY + frameH - 0.5, 'cm-cell');
    }
    for (i = 1; i < rows; i++) {
      var gy = frameY + i * cellH;
      line(grid, frameX + 0.5, gy, frameX + frameW - 0.5, gy, 'cm-cell');
    }

    /* 投影影像：高度按真实像素数等比 */
    var bandH = (c.imageHeightPx / pxH) * frameH;
    var clipped = bandH > frameH;
    var drawH = Math.min(bandH, frameH);
    if (drawH < 2) drawH = 2;
    var bandW = Math.round(frameW * 0.42);
    var bandX = frameX + (frameW - bandW) / 2;
    var bandY = frameY + (frameH - drawH) / 2;

    add(svg, 'rect', {
      x: roundTo(bandX, 2),
      y: roundTo(bandY, 2),
      width: roundTo(bandW, 2),
      height: roundTo(drawH, 2),
      class: 'cm-band'
    });
    line(svg, bandX + bandW / 2, bandY, bandX + bandW / 2, bandY + drawH, 'cm-band-center');

    if (clipped) {
      line(svg, frameX, frameY + 0.5, frameX + frameW, frameY + 0.5, 'cm-clip');
      line(svg, frameX, frameY + frameH - 0.5, frameX + frameW, frameY + frameH - 0.5, 'cm-clip');
    }

    add(svg, 'rect', {
      x: frameX,
      y: frameY,
      width: frameW,
      height: frameH,
      class: 'cm-sensor-frame'
    });
    text(svg, frameX, frameY + frameH + 14, '传感器像面（' + SENSOR.name + '）', 'cm-label--muted');

    /* 像高尺寸线与读数 */
    var annX = frameX + frameW + 10;
    line(svg, annX, bandY, annX, bandY + drawH, 'cm-bracket');
    line(svg, annX - 4, bandY, annX + 4, bandY, 'cm-bracket');
    line(svg, annX - 4, bandY + drawH, annX + 4, bandY + drawH, 'cm-bracket');
    var pxLabel = fixed(c.imageHeightPx, 1) + ' px';
    text(
      svg,
      annX + 8,
      bandY + drawH / 2 + 4,
      narrow ? pxLabel : '像高 ' + pxLabel,
      'cm-label--mono cm-halo'
    );

    /* 1 px 比例提示：像素阵列局部放大 */
    var labelW = narrow ? 76 : 118;
    var labelEnd = annX + 8 + labelW;
    var insetX;
    var gridTop;
    var cs;
    if (!narrow) {
      var availW = Math.max(96, W - 14 - labelEnd);
      cs = clamp(Math.floor(Math.min(availW / 8, (H - 100) / 5)), 10, 26);
      insetX = labelEnd + Math.max(0, Math.round((availW - cs * 8) / 2));
      gridTop = 46;
    } else {
      cs = clamp(Math.floor(Math.min((W - 24) / 8, (H - (frameY + frameH) - 112) / 5)), 9, 24);
      insetX = 12;
      gridTop = frameY + frameH + 54;
    }
    text(svg, insetX, gridTop - 12, '像素局部放大（每格 = 1 px）', 'cm-label cm-label--strong');
    var inset = add(svg, 'g', {});
    for (var r = 0; r < 5; r++) {
      for (var col = 0; col < 8; col++) {
        add(inset, 'rect', {
          x: insetX + col * cs,
          y: gridTop + r * cs,
          width: cs,
          height: cs,
          class: 'cm-px-cell' + (r === 0 && col === 0 ? ' cm-px-cell--on' : '')
        });
      }
    }

    var bracketY = gridTop + 5 * cs + 8;
    line(svg, insetX, bracketY, insetX + cs, bracketY, 'cm-bracket');
    line(svg, insetX + 0.5, bracketY - 4, insetX + 0.5, bracketY, 'cm-bracket');
    line(svg, insetX + cs - 0.5, bracketY - 4, insetX + cs - 0.5, bracketY, 'cm-bracket');
    text(svg, insetX + cs + 8, bracketY + 4, '1 px = ' + fixed(c.pixelPitch, 2) + ' μm', 'cm-label--mono cm-halo');
    text(svg, insetX, bracketY + 22, '像元间距即 GSD 的取样间隔', 'cm-label--muted cm-halo');

    /* 图注（HTML，可换行） */
    els.pxNote.textContent = '每格 ≈ ' + g + ' px';
    els.pxCaption.textContent =
      SENSOR.name +
      ' 传感器 ' +
      SENSOR.w +
      ' mm × ' +
      SENSOR.h +
      ' mm，像元 ' +
      fixed(c.pixelPitch, 2) +
      ' μm → 全幅 ' +
      c.display.sensorPxW +
      ' × ' +
      c.display.sensorPxH +
      ' px；图中每格代表 ≈ ' +
      g +
      ' px（等分绘制，非真实像素栅格）。';
  }

  /* ---------------- 读数与控制同步 ---------------- */

  function renderReadouts(c) {
    els.vYmm.textContent = c.display.imageHeightMm;
    els.vYpx.textContent = c.display.imageHeightPx;
    els.vGsd.textContent = c.display.gsdMmPerPixel;
    els.vFov.textContent = c.display.fovHDeg + '° / ' + c.display.fovVDeg + '°';
    els.vBack.textContent = c.display.sizeFrom300pxMm;

    els.hYmm.textContent =
      'y′ = f·h / Z = ' +
      fixed(c.focal, 0) +
      ' × ' +
      fixed(c.objectHeight, 0) +
      ' / ' +
      fixed(c.distance, 0);
    els.hYpx.textContent = 'px = ' + c.display.imageHeightMm + ' mm / ' + fixed(c.pixelPitch, 2) + ' μm';
    els.hGsd.textContent =
      'GSD = ' + fixed(c.pixelPitch, 2) + ' μm · ' + fixed(c.distance, 0) + ' / ' + fixed(c.focal, 0);
    els.hBack.textContent = '300 px × GSD（Z = ' + fixed(c.distance, 0) + ' mm 处）';

    if (c.overflow) {
      els.pxWarn.hidden = false;
      els.pxWarn.textContent =
        '注意：影像超出传感器范围（像高 ' +
        c.display.imageHeightPx +
        ' px > 传感器高度 ' +
        c.display.sensorPxH +
        ' px），图中影像在传感器边界处截断显示。';
    } else if (c.underOnePixel) {
      els.pxWarn.hidden = false;
      els.pxWarn.textContent =
        '注意：像高只有 ' + c.display.imageHeightPx + ' px，不足 1 个像素，传感器几乎采样不到有效影像。';
    } else {
      els.pxWarn.hidden = true;
      els.pxWarn.textContent = '';
    }
  }

  function paramsText(c) {
    return (
      'f ' +
      fixed(c.focal, 0) +
      ' mm · Z ' +
      fixed(c.distance, 0) +
      ' mm · h ' +
      fixed(c.objectHeight, 0) +
      ' mm · 像元 ' +
      fixed(c.pixelPitch, 2) +
      ' μm'
    );
  }

  function updateNotice(c) {
    var msgs = [];
    if (c.badPack) msgs.push('URL 里的参数包（p=…）无法解析，已改用默认参数。');
    if (c.clamped.length) {
      var names = [];
      for (var i = 0; i < c.clamped.length; i++) names.push(LABELS[c.clamped[i]] || c.clamped[i]);
      msgs.push(names.join('、') + ' 超出允许范围，已夹紧到边界值后显示。');
    }
    if (msgs.length) {
      els.noticeText.textContent = msgs.join(' ');
      els.notice.hidden = false;
    } else {
      els.notice.hidden = true;
      els.noticeText.textContent = '';
    }
    els.raySvg.setAttribute('aria-label', '针孔相机光路示意图，当前 ' + paramsText(c));
    els.pxSvg.setAttribute('aria-label', '传感器像素阵列与投影影像，当前像高 ' + c.display.imageHeightPx + ' 像素');
  }

  function formatParam(key, value) {
    return fixed(value, META[key].digits);
  }

  function syncControls(c) {
    for (var i = 0; i < NUM_KEYS.length; i++) {
      var key = NUM_KEYS[i];
      var input = els.inputs[key];
      var value = c.params[key];
      if (input && input.value !== String(value)) input.value = String(value);
      if (els.outs[key]) els.outs[key].textContent = formatParam(key, value);
    }
    var pressed = c.showRays ? 'true' : 'false';
    els.rays.setAttribute('aria-pressed', pressed);
    els.raysState.textContent = c.showRays ? '开' : '关';
  }

  /* ---------------- 渲染总入口 ---------------- */

  function applyParams(params) {
    try {
      var c = compute(params);
      current = c;
      syncControls(c);
      renderRay(c);
      renderPixels(c);
      renderReadouts(c);
      updateNotice(c);
      scheduleResizeReport();
    } catch (err) {
      if (window.console && window.console.error) window.console.error(err);
      els.noticeText.textContent = '组件渲染失败：' + (err && err.message ? err.message : err);
      els.notice.hidden = false;
      throw err;
    }
  }

  function redraw() {
    if (!current) return;
    renderRay(current);
    renderPixels(current);
    scheduleResizeReport();
  }

  function scheduleResizeReport() {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      resizeTimer = null;
      if (!app) return;
      var h = Math.round(document.documentElement.scrollHeight);
      if (h > 0) app.resize(h);
    }, 120);
  }

  /* ---------------- 交互 ---------------- */

  function applyParam(key, value) {
    if (!app) return;
    app.setParam(key, value);
  }

  function bindControls() {
    NUM_KEYS.forEach(function (key) {
      var input = els.inputs[key];
      if (!input) return;
      input.addEventListener('input', function () {
        var v = Number(input.value);
        if (isFinite(v)) applyParam(key, snap(clamp(v, META[key].min, META[key].max), META[key].step));
      });
    });

    els.rays.addEventListener('click', function () {
      applyParam('showRays', !(app && app.params.showRays));
    });

    function reset() {
      if (app) app.setParams(DEFAULTS);
    }
    els.reset.addEventListener('click', reset);
    els.reset2.addEventListener('click', reset);
  }

  function handleTarget(event) {
    var node = event.target;
    while (node && node !== els.raySvg) {
      if (node.getAttribute) {
        var h = node.getAttribute('data-handle');
        if (h) return h;
      }
      node = node.parentNode;
    }
    return null;
  }

  function bindRayInteractions() {
    var svg = els.raySvg;
    if (!svg) return;

    svg.style.touchAction = 'none';

    svg.addEventListener('pointerdown', function (event) {
      var which = handleTarget(event);
      if (!which || !rayGeom || !current) return;
      event.preventDefault();
      if (svg.setPointerCapture) {
        try {
          svg.setPointerCapture(event.pointerId);
        } catch (err) {
          /* 某些环境不支持指针捕获，仍可依赖 pointermove */
        }
      }
      drag = {
        handle: which,
        startX: event.clientX,
        startY: event.clientY,
        distance: current.distance,
        objectHeight: current.objectHeight,
        pointerId: event.pointerId
      };
      svg.classList.add('is-dragging');
      var handleEl = svg.querySelector('[data-focus-handle="' + which + '"]');
      if (handleEl) {
        handleEl.classList.add('is-active');
        handleEl.focus();
      }
    });

    svg.addEventListener('pointermove', function (event) {
      if (!drag || !rayGeom) return;
      event.preventDefault();
      var dx = event.clientX - drag.startX;
      var dy = event.clientY - drag.startY;
      if (drag.handle === 'height') {
        var h = drag.objectHeight - dy * rayGeom.mmPerPxH;
        h = snap(clamp(h, META.objectHeight.min, META.objectHeight.max), META.objectHeight.step);
        if (h !== current.objectHeight) applyParam('objectHeight', h);
      } else {
        var z = drag.distance + dx * rayGeom.mmPerPxZ;
        z = snap(clamp(z, META.distance.min, META.distance.max), META.distance.step);
        if (z !== current.distance) applyParam('distance', z);
      }
    });

    function endDrag(event) {
      if (!drag) return;
      var which = drag.handle;
      drag = null;
      svg.classList.remove('is-dragging');
      var handleEl = svg.querySelector('[data-focus-handle="' + which + '"]');
      if (handleEl) handleEl.classList.remove('is-active');
      if (event && svg.releasePointerCapture && event.pointerId !== undefined) {
        try {
          svg.releasePointerCapture(event.pointerId);
        } catch (err) {
          /* 忽略 */
        }
      }
    }

    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);

    svg.addEventListener('keydown', function (event) {
      var target = event.target;
      if (!target || !target.getAttribute) return;
      var which = target.getAttribute('data-focus-handle');
      if (!which || !current) return;

      var key = event.key;
      var meta = which === 'height' ? META.objectHeight : META.distance;
      var big = key === 'PageUp' || key === 'PageDown';
      var forward = key === 'ArrowUp' || key === 'ArrowRight' || key === 'PageUp';
      var backward = key === 'ArrowDown' || key === 'ArrowLeft' || key === 'PageDown';
      if (!forward && !backward) return;
      event.preventDefault();

      if (which === 'height') {
        /* ↑ = 目标更高，↓ = 更矮 */
        var stepH = big ? meta.step * 10 : meta.step;
        var h = snap(clamp(current.objectHeight + (forward ? stepH : -stepH), meta.min, meta.max), meta.step);
        applyParam('objectHeight', h);
      } else {
        /* → = 更远，← = 更近 */
        var stepZ = big ? 2000 : meta.step;
        var z = snap(clamp(current.distance + (forward ? stepZ : -stepZ), meta.min, meta.max), meta.step);
        applyParam('distance', z);
      }
    });
  }

  function observeWidth(el, cb) {
    if (!el) return;
    var last = -1;
    function check() {
      var w = Math.round(el.getBoundingClientRect().width);
      if (w !== last && w > 0) {
        last = w;
        cb();
      }
    }
    if (typeof window.ResizeObserver === 'function') {
      var ro = new window.ResizeObserver(check);
      ro.observe(el);
      observed.push(ro);
    }
    window.addEventListener('resize', check);
    check();
  }

  /* ---------------- 启动 ---------------- */

  function cacheEls() {
    els.rayWrap = document.getElementById('cm-ray-wrap');
    els.raySvg = document.getElementById('cm-ray-svg');
    els.pxWrap = document.getElementById('cm-px-wrap');
    els.pxSvg = document.getElementById('cm-px-svg');
    els.pxNote = document.getElementById('cm-px-note');
    els.pxCaption = document.getElementById('cm-px-caption');
    els.pxWarn = document.getElementById('cm-px-warn');
    els.rays = document.getElementById('cm-rays');
    els.raysState = document.getElementById('cm-rays-state');
    els.reset = document.getElementById('cm-reset');
    els.reset2 = document.getElementById('cm-reset-2');
    els.notice = document.getElementById('cm-notice');
    els.noticeText = document.getElementById('cm-notice-text');
    els.inputs = {};
    els.outs = {};
    for (var i = 0; i < NUM_KEYS.length; i++) {
      var key = NUM_KEYS[i];
      els.inputs[key] = document.getElementById('cm-' + key);
      els.outs[key] = document.getElementById('cm-' + key + '-out');
    }
    els.vYmm = document.getElementById('cm-v-ymm');
    els.vYpx = document.getElementById('cm-v-ypx');
    els.vGsd = document.getElementById('cm-v-gsd');
    els.vFov = document.getElementById('cm-v-fov');
    els.vBack = document.getElementById('cm-v-back');
    els.hYmm = document.getElementById('cm-h-ymm');
    els.hYpx = document.getElementById('cm-h-ypx');
    els.hGsd = document.getElementById('cm-h-gsd');
    els.hBack = document.getElementById('cm-h-back');
  }

  /* 调试钩子：任何时刻都可直接调用 */
  window.__cameraModel = {
    componentId: 'camera-model',
    version: '0.1.0',
    defaults: DEFAULTS,
    meta: META,
    compute: compute,
    /** 当前正在绘制的（已夹紧）参数副本 */
    current: function () {
      if (!current) return null;
      return {
        focal: current.focal,
        pixelPitch: current.pixelPitch,
        distance: current.distance,
        objectHeight: current.objectHeight,
        showRays: current.showRays
      };
    },
    /** 协议层收到的原始参数副本（可能含超范围值） */
    params: function () {
      if (!app) return null;
      var src = app.params;
      return {
        focal: src.focal,
        pixelPitch: src.pixelPitch,
        distance: src.distance,
        objectHeight: src.objectHeight,
        showRays: src.showRays
      };
    }
  };

  function init() {
    cacheEls();
    bindControls();
    bindRayInteractions();

    observeWidth(els.rayWrap, function () {
      if (current) renderRay(current);
      scheduleResizeReport();
    });
    observeWidth(els.pxWrap, function () {
      if (current) renderPixels(current);
      scheduleResizeReport();
    });

    app = window.EVSComp.start({
      componentId: 'camera-model',
      version: '0.1.0',
      defaults: DEFAULTS,
      apply: applyParams
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
