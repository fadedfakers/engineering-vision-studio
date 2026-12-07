/**
 * reader.js — 学生阅读端交互增强（无依赖）。
 *
 * 只做"锦上添花"：阅读进度、目录展开、组件自适应高度与加载失败提示、标题锚点。
 * 即使脚本被禁用，正文、图片和组件 iframe 仍然可以阅读。
 */
(function () {
  'use strict'

  /* ---------------------------------------------------------- 阅读进度 */
  var progress = document.querySelector('.progress')
  function updateProgress() {
    if (!progress) return
    var doc = document.documentElement
    var max = doc.scrollHeight - window.innerHeight
    var ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
    progress.style.width = (ratio * 100).toFixed(2) + '%'
  }
  window.addEventListener('scroll', updateProgress, { passive: true })
  window.addEventListener('resize', updateProgress)
  updateProgress()

  /* ---------------------------------------------------------- 目录抽屉 */
  var toc = document.querySelector('.toc')
  var tocToggle = document.querySelector('[data-toc-toggle]')
  if (toc && tocToggle) {
    if (toc.dataset.open === 'true') tocToggle.setAttribute('aria-expanded', 'true')
    tocToggle.addEventListener('click', function () {
      var open = toc.dataset.open === 'true'
      toc.dataset.open = open ? 'false' : 'true'
      tocToggle.setAttribute('aria-expanded', String(!open))
    })
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toc.dataset.open === 'true') {
        toc.dataset.open = 'false'
        tocToggle.setAttribute('aria-expanded', 'false')
        tocToggle.focus()
      }
    })
  }

  /* ---------------------------------------------------------- 标题锚点 */
  document.querySelectorAll('.article h2.evs-heading[id], .article h3.evs-heading[id]').forEach(function (h) {
    var link = document.createElement('a')
    link.className = 'heading-anchor'
    link.href = '#' + h.id
    link.setAttribute('aria-label', '本小节链接')
    link.textContent = '#'
    link.style.cssText =
      'margin-left:10px;color:#b9c2cc;font-family:var(--font-sans);font-size:0.7em;opacity:0;transition:opacity .15s'
    h.appendChild(link)
    h.addEventListener('mouseenter', function () {
      link.style.opacity = '1'
    })
    h.addEventListener('mouseleave', function () {
      link.style.opacity = '0'
    })
  })

  /* ------------------------------------------------- 交互组件高度与状态 */
  var frames = Array.prototype.slice.call(document.querySelectorAll('.evs-component-frame'))
  var byInstance = {}
  frames.forEach(function (frame) {
    var iframe = frame.querySelector('iframe')
    if (!iframe) return
    var instanceId = iframe.getAttribute('data-instance-id') || iframe.getAttribute('data-component-id')
    byInstance[instanceId] = frame
    byInstance[iframe.getAttribute('data-component-id')] = frame
  })

  function showFallback(frame, message) {
    if (!frame) return
    var fallback = frame.querySelector('.evs-component-fallback')
    if (!fallback) return
    fallback.hidden = false
    if (message) fallback.textContent = message
  }

  function hideFallback(frame) {
    if (!frame) return
    var fallback = frame.querySelector('.evs-component-fallback')
    if (fallback) fallback.hidden = true
  }

  function isFrameAlive(iframe) {
    try {
      var doc = iframe.contentDocument
      return !!(doc && doc.body && doc.body.childElementCount > 0)
    } catch (err) {
      return true // 跨域时无法判断，按"已加载"处理，避免误报
    }
  }

  window.addEventListener('message', function (event) {
    var data = event.data
    if (!data || typeof data !== 'object') return
    var source = event.source
    var frame = null
    frames.forEach(function (f) {
      var iframe = f.querySelector('iframe')
      if (iframe && iframe.contentWindow === source) frame = f
    })
    if (!frame) {
      frame = byInstance[data.instanceId] || null
    }

    if (data.type === 'evs:ready' && frame) {
      frame.classList.add('is-ready')
      hideFallback(frame)
      return
    }
    if (data.type === 'evs:resize' && frame) {
      var h = Number(data.height)
      if (h > 0 && h < 2400) {
        frame.style.height = Math.round(h) + 'px'
      }
      frame.classList.add('is-ready')
      hideFallback(frame)
      return
    }
    if (data.type === 'evs:error' && frame) {
      showFallback(frame)
    }
  })

  // iframe 加载失败（路径错误、文件缺失）时给出可读提示，而不是一片空白。
  // 懒加载的组件可能离首屏很远，所以只在它进入视口后才开始计时，避免"还没看到就报错"。
  var pending = frames.slice()

  function watchFrame(frame) {
    var iframe = frame.querySelector('iframe')
    if (!iframe) return
    var fallback = frame.querySelector('.evs-component-fallback')
    if (fallback) fallback.textContent = '交互实验加载中…'

    iframe.addEventListener('error', function () {
      showFallback(frame, '交互实验加载失败。请检查 component-library 目录是否完整，或刷新重试。')
    })
    iframe.addEventListener('load', function () {
      frame.classList.add('is-ready')
      hideFallback(frame)
      setTimeout(function () {
        try {
          var doc = iframe.contentDocument
          if (doc && doc.documentElement) {
            var h = Math.ceil(doc.documentElement.scrollHeight)
            if (h > 240 && h < 2400) frame.style.height = h + 'px'
          }
        } catch (err) {
          /* 跨域忽略 */
        }
      }, 300)
    })

    var started = false
    function startTimer() {
      if (started) return
      started = true
      setTimeout(function () {
        if (frame.classList.contains('is-ready')) return
        if (isFrameAlive(iframe)) return
        showFallback(frame, '交互实验加载较慢或未能加载。可刷新页面重试；下方图注与正文仍可阅读。')
      }, 10000)
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              startTimer()
              io.disconnect()
            }
          })
        },
        { rootMargin: '200px' },
      )
      io.observe(frame)
    } else {
      startTimer()
    }
  }

  pending.forEach(watchFrame)

  /* ---------------------------------------------------------- 回到顶部 */
  var toTop = document.createElement('a')
  toTop.href = '#top'
  toTop.textContent = '↑'
  toTop.setAttribute('aria-label', '回到顶部')
  toTop.style.cssText =
    'position:fixed;right:18px;bottom:22px;width:38px;height:38px;display:grid;place-items:center;' +
    'border-radius:50%;background:#161a21;color:#fff;font-family:var(--font-sans);font-size:15px;' +
    'opacity:0;pointer-events:none;transition:opacity .2s;z-index:40;text-decoration:none;'
  document.body.appendChild(toTop)
  window.addEventListener('scroll', function () {
    var show = window.scrollY > 900
    toTop.style.opacity = show ? '0.9' : '0'
    toTop.style.pointerEvents = show ? 'auto' : 'none'
  })

  /* ---------------------------------------------------------- 页内导航 */
  var navBox = document.querySelector('[data-page-outline]')
  if (navBox) {
    var headings = Array.prototype.slice.call(document.querySelectorAll('.article h2.evs-heading[id]'))
    if (headings.length >= 3) {
      navBox.innerHTML =
        '<p class="outline-title">本页内容</p><ol>' +
        headings
          .map(function (h) {
            return '<li><a href="#' + h.id + '">' + (h.textContent || '').replace(/#$/, '') + '</a></li>'
          })
          .join('') +
        '</ol>'
    }
  }

  /* ---------------------------------------------------------- 图片热点（动态图片） */
  function escText(text) {
    return String(text === undefined || text === null ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function initHotspots() {
    var roots = Array.prototype.slice.call(document.querySelectorAll('[data-hotspot]'))
    roots.forEach(function (root) {
      var figure = root.closest('.evs-hotspot-figure')
      var dots = Array.prototype.slice.call(root.querySelectorAll('.evs-hotspot-dot'))
      var legend = figure ? Array.prototype.slice.call(figure.querySelectorAll('.evs-hotspot-legend-btn')) : []
      var card = root.querySelector('[data-hotspot-card]')
      var tourBtn = root.querySelector('[data-hotspot-tour]')
      if (!dots.length || !card) return

      var active = -1
      var pinned = false
      var tourTimer = null
      var hoverMode = root.getAttribute('data-mode') !== 'click'

      function place(index) {
        var dot = dots[index]
        var rootRect = root.getBoundingClientRect()
        var dotRect = dot.getBoundingClientRect()
        if (!rootRect.width) return
        var cardW = card.offsetWidth || 260
        var cardH = card.offsetHeight || 80
        var cx = dotRect.left - rootRect.left + dotRect.width / 2
        var cy = dotRect.top - rootRect.top + dotRect.height / 2
        var left = cx > rootRect.width * 0.55 ? cx - cardW - 16 : cx + 16
        left = Math.max(8, Math.min(rootRect.width - cardW - 8, left))
        var top = Math.max(8, Math.min(rootRect.height - cardH - 8, cy - cardH / 2))
        card.style.left = left + 'px'
        card.style.top = top + 'px'
      }

      function show(index) {
        var dot = dots[index]
        if (!dot) return
        active = index
        card.innerHTML =
          '<span class="evs-hotspot-card-index">' + (index + 1) + '</span>' +
          '<strong>' + escText(dot.getAttribute('data-title')) + '</strong>' +
          (dot.getAttribute('data-text') ? '<p>' + escText(dot.getAttribute('data-text')) + '</p>' : '')
        place(index)
        card.hidden = false
        dots.forEach(function (d, i) {
          d.setAttribute('aria-expanded', String(i === index))
        })
        legend.forEach(function (btn, i) {
          btn.classList.toggle('is-active', i === index)
        })
      }

      function hide(force) {
        if (pinned && !force) return
        card.hidden = true
        dots.forEach(function (d) {
          d.setAttribute('aria-expanded', 'false')
        })
        legend.forEach(function (btn) {
          btn.classList.remove('is-active')
        })
        active = -1
      }

      function stopTour() {
        if (tourTimer) {
          clearInterval(tourTimer)
          tourTimer = null
        }
        if (tourBtn) {
          tourBtn.setAttribute('aria-pressed', 'false')
          tourBtn.textContent = '自动巡览'
        }
      }

      function startTour() {
        pinned = false
        var i = 0
        show(0)
        tourTimer = setInterval(function () {
          i = (i + 1) % dots.length
          show(i)
        }, 2400)
        if (tourBtn) {
          tourBtn.setAttribute('aria-pressed', 'true')
          tourBtn.textContent = '停止巡览'
        }
      }

      dots.forEach(function (dot, i) {
        dot.addEventListener('pointerenter', function () {
          if (hoverMode && !pinned) show(i)
        })
        dot.addEventListener('focus', function () {
          show(i)
        })
        dot.addEventListener('pointerleave', function () {
          if (!pinned) hide(true)
        })
        dot.addEventListener('blur', function () {
          if (!pinned) hide(true)
        })
        dot.addEventListener('click', function (event) {
          event.preventDefault()
          stopTour()
          if (pinned && active === i) {
            pinned = false
            hide(true)
          } else {
            pinned = true
            show(i)
          }
        })
        dot.addEventListener('keydown', function (event) {
          if (event.key === 'Escape') {
            pinned = false
            hide(true)
            dot.blur()
          }
        })
      })

      legend.forEach(function (btn, i) {
        btn.addEventListener('pointerenter', function () {
          if (hoverMode && !pinned) show(i)
        })
        btn.addEventListener('focus', function () {
          show(i)
        })
        btn.addEventListener('click', function () {
          stopTour()
          pinned = true
          show(i)
        })
      })

      if (tourBtn) {
        tourBtn.addEventListener('click', function () {
          if (tourTimer) stopTour()
          else startTour()
        })
      }

      var img = root.querySelector('img')
      if (img) {
        img.addEventListener('load', function () {
          if (active >= 0 && !card.hidden) place(active)
        })
      }
      window.addEventListener('resize', function () {
        if (active >= 0 && !card.hidden) place(active)
      })
      root.addEventListener('pointerleave', function () {
        if (!pinned && !tourTimer) hide(true)
      })
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && !card.hidden) {
          pinned = false
          hide(true)
        }
      })
    })
  }

  initHotspots()
})()
