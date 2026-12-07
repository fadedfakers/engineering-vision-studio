/**
 * theme.js — 组件库共享运行时（参数解析 + 与编辑器/阅读端的消息协议）。
 *
 * 组件按 component-library/CONTRACT.md 第 3、4 节使用：
 *   var app = EVSComp.start({
 *     componentId: 'camera-model',
 *     version: '0.1.0',
 *     defaults: { focal: 35 },
 *     apply: function (params) { ... }
 *   });
 *   app.params            // 当前参数
 *   app.setParam('focal', 50)  // 内部控件改变参数
 */
(function (global) {
  'use strict';

  function coerce(value, fallback) {
    if (value === undefined || value === null || value === '') return fallback;
    if (typeof fallback === 'number') {
      var n = Number(value);
      return isNaN(n) ? fallback : n;
    }
    if (typeof fallback === 'boolean') {
      if (value === 'true' || value === '1' || value === 1 || value === true) return true;
      if (value === 'false' || value === '0' || value === 0 || value === false) return false;
      return fallback;
    }
    return String(value);
  }

  function readParams(defaults) {
    var params = {};
    Object.keys(defaults).forEach(function (k) {
      params[k] = defaults[k];
    });
    var search = global.location && global.location.search ? global.location.search : '';
    var query = new URLSearchParams(search);

    if (query.has('p')) {
      try {
        var packed = JSON.parse(query.get('p'));
        if (packed && typeof packed === 'object') {
          Object.keys(defaults).forEach(function (k) {
            if (Object.prototype.hasOwnProperty.call(packed, k)) {
              params[k] = coerce(packed[k], defaults[k]);
            }
          });
        }
      } catch (err) {
        /* 参数包损坏时保持默认值，并在界面上提示 */
        params.__paramError = true;
      }
    }

    Object.keys(defaults).forEach(function (k) {
      if (query.has(k)) params[k] = coerce(query.get(k), defaults[k]);
    });
    return params;
  }

  function clampNumber(n, min, max) {
    if (typeof min === 'number' && n < min) return min;
    if (typeof max === 'number' && n > max) return max;
    return n;
  }

  function fmt(n, digits) {
    if (typeof n !== 'number' || !isFinite(n)) return '—';
    var d = typeof digits === 'number' ? digits : 0;
    return n.toFixed(d);
  }

  global.EVSComp = {
    start: function (options) {
      var defaults = options.defaults || {};
      var apply = options.apply || function () {};
      var state = { params: readParams(defaults), failed: false };

      function notify(type, payload) {
        try {
          if (global.parent && global.parent !== global) {
            global.parent.postMessage(Object.assign({ type: type }, payload || {}), '*');
          }
        } catch (err) {
          /* 跨域父页面不可用时静默 */
        }
      }

      function render() {
        if (state.failed) return;
        try {
          apply(state.params);
        } catch (err) {
          state.failed = true;
          notify('evs:error', { message: String(err && err.message ? err.message : err) });
          var box = global.document.querySelector('[data-evs-error]');
          if (box) {
            box.hidden = false;
            box.textContent = '组件运行出错：' + (err && err.message ? err.message : err);
          }
          if (global.console && global.console.error) global.console.error(err);
        }
      }

      var api = {
        componentId: options.componentId,
        version: options.version,
        get params() {
          return state.params;
        },
        render: render,
        setParam: function (key, value) {
          state.params[key] = value;
          render();
        },
        setParams: function (patch) {
          Object.keys(patch || {}).forEach(function (k) {
            if (Object.prototype.hasOwnProperty.call(defaults, k)) {
              state.params[k] = coerce(patch[k], state.params[k]);
            }
          });
          render();
        },
        reset: function () {
          state.params = readParams(defaults);
          render();
        },
        ready: function () {
          notify('evs:ready', { componentId: options.componentId, version: options.version });
        },
        resize: function (height) {
          notify('evs:resize', { height: height });
        },
        fail: function (message) {
          state.failed = true;
          notify('evs:error', { message: String(message) });
        },
        clampNumber: clampNumber,
        fmt: fmt
      };

      global.addEventListener('message', function (event) {
        var data = event.data;
        if (!data || typeof data !== 'object') return;
        if (data.type === 'evs:setParams') api.setParams(data.params || {});
        else if (data.type === 'evs:reset') api.reset();
      });

      if (global.document.readyState === 'loading') {
        global.document.addEventListener('DOMContentLoaded', function () {
          render();
          api.ready();
        });
      } else {
        render();
        api.ready();
      }
      return api;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
