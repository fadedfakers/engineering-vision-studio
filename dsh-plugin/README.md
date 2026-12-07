# DSH 插件源码（教材工作台）

把 `EngineeringVisionStudio/` 这套数字教材挂到 **DSH**（DeepSeek Harness）里的插件源码。
它由两个「函数体」组成，交给 DSH 的动态 Cordis 插件机制执行：

| 文件 | 作用 |
|---|---|
| `host.js` | 宿主半边：在 DSH 自己的 HTTP 服务上注册同源前缀路由 `/evs-studio`，把项目目录按静态站提供；提供 `status / pages / reloadRoot` 三个包内 RPC |
| `client.js` | 客户端半边：注册左侧插件栏入口、全屏工作台主面板、输入框上方的对话窗口 |
| `manifest.json` | 插件元数据：路由、RPC、插槽、依赖服务（给人看，也可供工具读取） |

> `host.js` / `client.js` 的内容不是独立模块，而是 **函数体**：DSH 求值后会得到 `{ apply(ctx) {...} }` 形式的 Cordis Plugin。不要给它们加 `import` / `export`。

## 前置条件

1. 一台能运行 DSH 的机器，且当前会话使用 **cordis 预设**（提供 `cordis_define` / `cordis_run` 工具）。
2. 工作区里存在本项目目录，包含：
   - `exports/chapter-00-intro/index.html`
   - `projects/chapter-00-intro/project.json`
   （`host.js` 会按候选路径自动探测；换机器后改 `CANDIDATES` 第一项即可。）

## 挂载方式（动态插件，5 分钟）

1. 让 agent 在当前会话里调用 `cordis_define`：
   - `plugin.kind = "new"`，`idPrefix = "evsbk"`
   - `code.host` = `host.js` 的全部内容
   - `code.client` = `client.js` 的全部内容
2. 调用 `cordis_run`（首次用 `mode: "run"`）。
3. 在对话的 Run 卡片里点允许（客户端插件需要一次授权；双勾可放行后续版本）。
4. 刷新页面后可见：
   - 左侧插件栏出现「教材工作台」图标；
   - 点它进入全屏工作台；
   - 对话输入框上方出现可折叠的「工程视觉工作台」，展开后有对话窗口。

之后任何修改都走 `cordis_define`（`plugin.kind = "existing"` + 原 pluginId）→ `cordis_run`（`mode: "update"`），不要新建插件。

## 它注册了什么

| 位置 | 插槽 | 说明 |
|---|---|---|
| 左侧插件栏 | `sidebar.panellist` | 图标 + 标签「教材工作台」，选中态跟随主区域 |
| 主区域 | `main`（key `evs-studio`） | 页面下拉、第0章成品 / 编辑器、桌面·手机、刷新 |
| 输入框上方 | `conversation.input.dock` | 折叠横条 + 展开后的 iframe 与对话输入 |

同源路由：

```
/evs-studio/exports/chapter-00-intro/index.html   第0章成品
/evs-studio/editor/index.html                     可视化编辑器
/evs-studio/component-library/...                 交互组件
/evs-studio/assets/...                            素材
/evs-studio/projects/.../project.json             项目数据
```

因为与 DSH 页面同源，iframe 不受跨域/CSP 阻挡，编辑器里的预览与导出也能正常读取素材。

## 对话窗口怎么工作

对话槽位（`conversation.input.dock`）的组件会拿到标准属性 `inputActions`，发送时执行：

```js
inputActions.setDraft('【教材工作台 · 当前页标题】' + 文本)
// 下一拍提交，等价于用户在输入框里按回车
ctx.timeout(() => inputActions.submit(), 40)
```

所以消息就是**当前会话的用户消息**，agent 会正常收到并处理；面板底部显示最近 4 条已发送记录。
点击主面板的「在对话中提需求」会切回会话并自动展开对话窗口（插件内部用共享状态桥接两个插槽）。

## 常见问题

| 现象 | 处理 |
|---|---|
| iframe 显示 503「找不到教材目录」 | 项目目录不在候选路径里，或缺少 `exports/chapter-00-intro/index.html`；改 `host.js` 的 `CANDIDATES` 或把目录放回工作区 |
| 左侧栏没有图标 | 客户端授权未通过；Run 卡片批准后刷新页面 |
| 点图标后主区域空白 | `main` 面板未注册成功；查看 Run 卡片或客户端诊断信息，重新定义新版本 |
| 对话按钮显示「未连接输入」 | 当前插槽未提供 `inputActions`；确认界面在会话视图内（不是空白新会话） |
| 重启 DSH 后插件消失 | 动态插件是进程内的临时扩展；要长期保留，需要做成正式插件包并写进 `cordis.yml` 组合行 |

## 长期化（可选）

动态插件适合试用与迭代；要长期挂载：

1. 把这两个函数体包装成正式 DSH 插件包（`dsh.client` / 宿主插件入口）；
2. 在 host 组合或 preset 的 `cordis.yml` 里加一行插件；
3. 重建 Web 产物后刷新页面。

这样重启后仍在，也能分发给其他 DSH 用户安装。

## 两种形态

| 形态 | 位置 | 适用 |
|---|---|---|
| 动态插件（会话内临时） | 本目录 `host.js` / `client.js` | 5 分钟试装、随时改，重启 DSH 后消失 |
| **正式插件包（推荐）** | `package/`（`dsh.bundle` + `dsh.client` + 宿主路由） | 装进 profile，随 DSH 启动，长期可用、可分发 |

正式包的安装、验证、卸载与排障见 `package/README.md`。两者不要同时启用，否则左侧栏会出现两个「教材工作台」。
