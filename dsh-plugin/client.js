/**
 * client.js — DSH 动态 Cordis 插件的「客户端半边」源码。
 *
 * 这是一个函数体：DSH 的动态插件求值器把它当作 `code.client` 执行，返回值是一个 Cordis Plugin 对象。
 * 它在 DSH 的浏览器页面里注册三处 UI，并提供内置对话窗口：
 *
 *   1. sidebar.panellist —— 左侧插件栏入口「教材工作台」（图标 + 选中态）
 *   2. main (key: evs-studio) —— 全屏工作台：第0章成品 / 编辑器、页面下拉、桌面/手机、刷新
 *   3. conversation.input.dock —— 会话输入框上方的对话条/对话框，
 *      通过插槽标准属性 inputActions.setDraft(text) + inputActions.submit()
 *      把消息作为当前会话的用户消息发送出去，实现“边看教材边提需求”。
 *
 * 可用的客户端内置对象：React / ctx / host / styles / console。
 * 不使用 JSX、import、document、window 等未确认的全局。
 */

const ROUTE = '/evs-studio'

const CSS = [
  '.evs-dock,.evs-panel{font-family:inherit;color:var(--dsw-alias-label-primary);}',
  '.evs-dock-bar{display:flex;align-items:center;gap:10px;padding:8px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);}',
  '.evs-dock-title{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:650;letter-spacing:.02em;}',
  '.evs-dock-badge{font-size:10px;font-weight:600;color:#fff;background:#1f5f8b;border-radius:999px;padding:1px 7px;}',
  '.evs-dock-meta{font-size:11.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
  '.evs-dock-spacer,.evs-panel-spacer{flex:1;}',
  '.evs-dock button,.evs-panel button,.evs-panel select{font:inherit;font-size:12px;color:var(--dsw-alias-label-primary);background:transparent;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:4px 9px;cursor:pointer;line-height:1.4;}',
  '.evs-panel select{font-size:12px;}',
  '.evs-dock button:hover,.evs-panel button:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);}',
  '.evs-dock button[data-active="true"],.evs-panel button[data-active="true"]{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:#fff;}',
  '.evs-dock button:disabled{opacity:.45;cursor:default;}',
  '.evs-dock a{font-size:11.5px;color:var(--dsw-alias-label-secondary);text-decoration:none;border-bottom:1px dashed currentColor;}',
  '.evs-dock a:hover{color:var(--dsw-alias-brand-primary);}',
  '.evs-dock-panel{margin-top:8px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-base);overflow:hidden;}',
  '.evs-dock-tabs{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);}',
  '.evs-dock-state{font-size:11px;color:var(--dsw-alias-state-success-primary);}',
  '.evs-dock-state[data-error="true"]{color:var(--dsw-alias-state-error-primary);}',
  '.evs-dock-frame{position:relative;background:#f2f4f7;display:flex;justify-content:center;overflow:auto;}',
  '.evs-dock-frame iframe{border:0;width:100%;height:420px;background:#fff;display:block;}',
  '.evs-dock-frame[data-device="phone"] iframe{width:390px;max-width:100%;}',
  '.evs-dock-chat{display:flex;gap:8px;align-items:flex-end;padding:10px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);}',
  '.evs-dock-chat textarea{flex:1;resize:vertical;min-height:38px;max-height:120px;font:inherit;font-size:12.5px;line-height:1.5;padding:8px 10px;border-radius:9px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);}',
  '.evs-dock-chat textarea:focus{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}',
  '.evs-dock-send{font:inherit;font-size:12.5px;font-weight:600;color:#fff;background:#1f5f8b;border:1px solid #1f5f8b;border-radius:9px;padding:8px 14px;cursor:pointer;}',
  '.evs-dock-send:disabled{opacity:.45;cursor:default;}',
  '.evs-dock-log{display:flex;flex-direction:column;gap:2px;padding:0 12px 9px;font-size:11px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1);}',
  '.evs-panel{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);}',
  '.evs-panel-head{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);flex-wrap:wrap;}',
  '.evs-panel-title{font-size:13px;font-weight:650;}',
  '.evs-panel-sub{font-size:11.5px;color:var(--dsw-alias-label-secondary);}',
  '.evs-panel-actions{margin-left:auto;display:flex;gap:6px;align-items:center;flex-wrap:wrap;}',
  '.evs-panel-frame{flex:1;min-height:0;display:flex;justify-content:center;background:#eef1f4;overflow:auto;}',
  '.evs-panel-frame iframe{border:0;width:100%;height:100%;min-height:320px;background:#fff;display:block;}',
  '.evs-panel-frame[data-device="phone"] iframe{width:390px;max-width:100%;}',
  '.evs-panel-foot{display:flex;gap:10px;align-items:center;padding:8px 14px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:11.5px;color:var(--dsw-alias-label-secondary);}',
  '.evs-cta{font:inherit;font-size:12.5px;font-weight:600;color:#fff !important;background:#1f5f8b !important;border:1px solid #1f5f8b !important;border-radius:9px;padding:6px 12px !important;cursor:pointer;}',
].join('\n')

function clockText() {
  const now = new Date()
  const pad = (n) => (n < 10 ? '0' + n : String(n))
  return pad(now.getHours()) + ':' + pad(now.getMinutes())
}

return {
  inject: ['timer'],
  apply(ctx) {
    const slots = ctx.get('slots')
    if (slots === undefined) {
      console.error('[evs-studio] 缺少 slots 服务，界面无法挂载')
      return
    }
    const layout = ctx.get('layout')
    ctx.effect(() => styles.insert(CSS))
    const h = React.createElement

    // 侧栏入口与对话窗口之间的共享状态：点「在对话中提需求」后自动展开对话窗口
    const ui = { dockOpen: false, listeners: new Set() }
    function notify() {
      ui.listeners.forEach((fn) => {
        try {
          fn()
        } catch (err) {
          console.error('[evs-studio] listener failed', err && err.message)
        }
      })
    }
    function requestDockOpen() {
      ui.dockOpen = true
      notify()
    }
    function takeDockOpen() {
      const value = ui.dockOpen
      ui.dockOpen = false
      return value
    }
    function subscribeDock(fn) {
      ui.listeners.add(fn)
      return () => {
        ui.listeners.delete(fn)
      }
    }

    function PanelIcon(props) {
      const size = (props && props.size) || 20
      const active = !!(props && props.active)
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: active ? 'var(--dsw-alias-brand-primary)' : 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        h('path', { d: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5H6.5A2.5 2.5 0 0 0 4 21z' }),
        h('path', { d: 'M4 18.5A2.5 2.5 0 0 1 6.5 16H20' }),
        h('path', { d: 'M9 3v9l2.5-1.8L14 12V3' }),
      )
    }

    function useStudioData() {
      const [status, setStatus] = React.useState({ loading: true, ok: false })
      const [book, setBook] = React.useState({ title: '教材', pages: [] })
      const [nonce, setNonce] = React.useState(0)
      React.useEffect(() => {
        let alive = true
        host
          .call('status', {})
          .then((value) => {
            if (alive) setStatus({ loading: false, ok: !!(value && value.ok), error: (value && value.error) || null })
          })
          .catch((err) => {
            if (alive) setStatus({ loading: false, ok: false, error: String((err && err.message) || err) })
          })
        host
          .call('pages', {})
          .then((value) => {
            if (!alive || !value || !value.ok) return
            setBook({ title: value.book || '教材', pages: value.pages || [] })
          })
          .catch(() => {})
        return () => {
          alive = false
        }
      }, [nonce])
      return { status: status, book: book, nonce: nonce, reload: () => setNonce((value) => value + 1) }
    }

    function Dock(props) {
      const safeProps = props || {}
      const actions = safeProps.inputActions || (safeProps.standard && safeProps.standard.inputActions) || null
      const data = useStudioData()
      const [open, setOpen] = React.useState(false)
      const [tab, setTab] = React.useState('chapter')
      const [device, setDevice] = React.useState('desktop')
      const [page, setPage] = React.useState('')
      const [draft, setDraft] = React.useState('')
      const [log, setLog] = React.useState([])

      React.useEffect(
        () =>
          subscribeDock(() => {
            if (takeDockOpen()) setOpen(true)
          }),
        [],
      )

      React.useEffect(() => {
        if (!page && data.book.pages.length) setPage(data.book.pages[0].file)
      }, [data.book.pages.length])

      const currentPage = data.book.pages.find((item) => item.file === page) || data.book.pages[0] || null
      const src =
        ROUTE +
        (tab === 'editor'
          ? '/editor/index.html'
          : '/exports/chapter-00-intro/' + (currentPage ? currentPage.file : 'index.html')) +
        '?v=' + data.nonce

      function appendLog(text, error) {
        setLog((items) => [{ text: text, time: clockText(), error: !!error }].concat(items).slice(0, 4))
      }

      function send() {
        const text = draft.trim()
        if (!text) return
        if (!actions || typeof actions.setDraft !== 'function' || typeof actions.submit !== 'function') {
          appendLog('当前输入槽位没有暴露提交动作，无法直接发送', true)
          return
        }
        const label = tab === 'editor' ? '编辑器' : currentPage ? currentPage.title : '第0章'
        actions.setDraft('【教材工作台 · ' + label + '】' + text)
        ctx.timeout(() => actions.submit(), 40)
        setDraft('')
        appendLog(text, false)
      }

      function onKeyDown(event) {
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault()
          send()
        }
      }

      const bar = h(
        'div',
        { className: 'evs-dock-bar' },
        h('span', { className: 'evs-dock-title' }, h('span', { className: 'evs-dock-badge' }, '教材'), '工程视觉工作台'),
        h('span', { className: 'evs-dock-meta' }, data.book.title + (currentPage ? ' · ' + currentPage.title : '')),
        h(
          'span',
          { className: 'evs-dock-state', 'data-error': !data.status.loading && !data.status.ok ? 'true' : 'false' },
          data.status.loading ? '连接中…' : data.status.ok ? '已连接' : '未连接',
        ),
        h('span', { className: 'evs-dock-spacer' }),
        h('button', { onClick: () => setOpen((value) => !value) }, open ? '收起工作台' : '展开工作台'),
      )

      if (!open) return h('div', { className: 'evs-dock' }, bar)

      const tabs = h(
        'div',
        { className: 'evs-dock-tabs' },
        h('button', { 'data-active': String(tab === 'chapter'), onClick: () => setTab('chapter') }, '第0章成品'),
        h('button', { 'data-active': String(tab === 'editor'), onClick: () => setTab('editor') }, '编辑器'),
        tab === 'chapter'
          ? h(
              'select',
              { value: page, onChange: (event) => setPage(event.target.value) },
              data.book.pages.map((item) => h('option', { key: item.file, value: item.file }, item.title)),
            )
          : null,
        h('span', { className: 'evs-dock-spacer' }),
        h('button', { 'data-active': String(device === 'desktop'), onClick: () => setDevice('desktop') }, '桌面'),
        h('button', { 'data-active': String(device === 'phone'), onClick: () => setDevice('phone') }, '手机'),
        h('button', { onClick: data.reload }, '刷新'),
        h('a', { href: src, target: '_blank', rel: 'noreferrer' }, '新窗口打开'),
      )

      const frame = h(
        'div',
        { className: 'evs-dock-frame', 'data-device': device },
        h('iframe', { key: src, src: src, title: '工程视觉数字教材', loading: 'lazy' }),
      )

      const chat = h(
        'div',
        { className: 'evs-dock-chat' },
        h('textarea', {
          value: draft,
          placeholder: '在这里直接提修改或新需求，回车发送（Shift+回车换行）',
          onChange: (event) => setDraft(event.target.value),
          onKeyDown: onKeyDown,
        }),
        h('button', { className: 'evs-dock-send', onClick: send, disabled: !draft.trim() || !actions }, actions ? '发送到对话' : '未连接输入'),
      )

      const logRows = log.length
        ? h(
            'div',
            { className: 'evs-dock-log' },
            log.map((item, index) =>
              h(
                'span',
                { key: index, style: item.error ? { color: 'var(--dsw-alias-state-error-primary)' } : undefined },
                '· ' + item.time + ' ' + (item.error ? item.text : '已发送：' + item.text.slice(0, 42) + (item.text.length > 42 ? '…' : '')),
              ),
            ),
          )
        : null

      return h('div', { className: 'evs-dock' }, bar, h('div', { className: 'evs-dock-panel' }, tabs, frame, chat, logRows))
    }

    function Workbench() {
      const data = useStudioData()
      const [tab, setTab] = React.useState('chapter')
      const [device, setDevice] = React.useState('desktop')
      const [page, setPage] = React.useState('')

      React.useEffect(() => {
        if (!page && data.book.pages.length) setPage(data.book.pages[0].file)
      }, [data.book.pages.length])

      const currentPage = data.book.pages.find((item) => item.file === page) || data.book.pages[0] || null
      const src =
        ROUTE +
        (tab === 'editor'
          ? '/editor/index.html'
          : '/exports/chapter-00-intro/' + (currentPage ? currentPage.file : 'index.html')) +
        '?v=' + data.nonce

      function goChat() {
        requestDockOpen()
        if (layout && typeof layout.selectPanel === 'function') layout.selectPanel('conversation')
      }

      return h(
        'div',
        { className: 'evs-panel' },
        h(
          'header',
          { className: 'evs-panel-head' },
          h('span', { className: 'evs-panel-title' }, '工程视觉数字教材 · 工作台'),
          h('span', { className: 'evs-panel-sub' }, data.book.title),
          h('button', { 'data-active': String(tab === 'chapter'), onClick: () => setTab('chapter') }, '第0章成品'),
          h('button', { 'data-active': String(tab === 'editor'), onClick: () => setTab('editor') }, '编辑器'),
          tab === 'chapter'
            ? h(
                'select',
                { value: page, onChange: (event) => setPage(event.target.value), 'aria-label': '选择页面' },
                data.book.pages.map((item) => h('option', { key: item.file, value: item.file }, item.title)),
              )
            : null,
          h(
            'div',
            { className: 'evs-panel-actions' },
            h('button', { 'data-active': String(device === 'desktop'), onClick: () => setDevice('desktop') }, '桌面'),
            h('button', { 'data-active': String(device === 'phone'), onClick: () => setDevice('phone') }, '手机'),
            h('button', { onClick: data.reload }, '刷新'),
            h('button', { className: 'evs-cta', onClick: goChat }, '在对话中提需求'),
          ),
        ),
        h('div', { className: 'evs-panel-frame', 'data-device': device }, h('iframe', { key: src, src: src, title: '工程视觉数字教材' })),
        h(
          'footer',
          { className: 'evs-panel-foot' },
          h('span', null, data.status.loading ? '正在连接宿主路由…' : data.status.ok ? '已挂载 /evs-studio' : '未挂载：' + (data.status.error || '未知错误')),
          h('span', { className: 'evs-panel-spacer' }),
          h('span', null, '点「在对话中提需求」会切回对话并展开输入框上方的对话窗口。'),
        ),
      )
    }

    slots.inject('sidebar.panellist', () =>
      slots.register({ name: 'sidebar.panellist', id: 'evs-studio', order: 50, label: '教材工作台' }, (props) => h(PanelIcon, props)),
    )
    slots.inject('main', () => slots.register({ name: 'main', key: 'evs-studio' }, () => h(Workbench)))
    slots.inject('conversation.input.dock', () =>
      slots.register({ name: 'conversation.input.dock', id: 'evs-studio', order: 5, label: '教材工作台' }, (props) => h(Dock, props)),
    )

    console.log('[evs-studio] client ready (sidebar + main + dock)')
  },
}
