# dsh-evs-studio（正式 DSH 插件包）

工程视觉数字教材工作台：左侧插件栏入口 + 全屏工作台 + 会话输入框上方的对话窗口。
这是 `dsh-plugin/` 里动态插件版本的**正式包形态**，装进 DSH profile 后随 DSH 启动，重启不丢。

## 包结构

```
package/
├─ package.json        # dsh.bundle.patch + dsh.client（DSH 识别这两处）
├─ cordis.patch.yml    # 向组合插入一行：{ id: evs-studio, name: dsh-evs-studio }
├─ src/index.js        # 宿主半边：/evs-studio 同源静态路由（node:fs 直读，无外部依赖）
└─ lib/client.js       # 客户端半边：ModuleLoader 包，注册 sidebar.panellist / main / conversation.input.dock
```

- 宿主依赖服务：`webServer`
- 客户端依赖服务：`slots`、`timer`（`layout` 用可选方式读取）
- 无运行时 npm 依赖（不用 React 包：客户端通过 DSH 的 ModuleLoader `require('react')`）

## 安装（Windows / PowerShell）

```powershell
$profile = Join-Path $env:DSH_HOME 'profiles\web'   # 默认 C:\Users\<你>\.dsh\profiles\web
$pkg = 'C:\Users\Administrator\Desktop\cv\EngineeringVisionStudio\dsh-plugin\package'

# 1) 以本地链接方式装进 profile
cd $profile
pnpm add "link:$pkg"

# 2) 把包加入 profile 的 bundle 列表（package.json 的 dsh.profile.bundles）
node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));if(!p.dsh.profile.bundles.includes('dsh-evs-studio')){p.dsh.profile.bundles.push('dsh-evs-studio');fs.writeFileSync('package.json',JSON.stringify(p,null,2)+'\n');}"
```

3. **重启 DSH**（关闭当前 `dsh web` 进程再启动）：

```powershell
cd "C:\Users\Administrator\Desktop\暑期课程\tools\deepseek-harness-local"
.\node_modules\.bin\dsh.cmd web --port 3080
```

启动日志出现下面这行即挂载成功：

```
[evs-studio] host plugin ready, route = /evs-studio
```

## 教材目录

宿主默认按以下顺序找项目：`DSH_EVS_STUDIO_ROOT` → 常见绝对路径 → DSH 进程 cwd 下的 `EngineeringVisionStudio`。
换机器时最稳的做法是设置环境变量：

```powershell
$env:DSH_EVS_STUDIO_ROOT = 'D:\教材\EngineeringVisionStudio'
```

（该目录需包含 `exports/chapter-00-intro/index.html` 与 `projects/chapter-00-intro/project.json`。）

## 挂载后有什么

| 位置 | 说明 |
|---|---|
| 左侧插件栏 | 「教材工作台」图标，点击进入全屏工作台 |
| 主区域 | 第0章成品 / 编辑器、页面下拉、桌面·手机、刷新 |
| 输入框上方 | 折叠工作台 + 对话窗口；回车把需求发进当前会话 |

同源路由（iframe 直接可用，无跨域）：

```
/evs-studio/exports/chapter-00-intro/index.html
/evs-studio/editor/index.html
/evs-studio/component-library/...
/evs-studio/assets/...
/evs-studio/projects/chapter-00-intro/project.json
```

## 验证

- `curl http://127.0.0.1:3080/evs-studio/exports/chapter-00-intro/index.html` → 200
- 页面左侧出现图标；点开主区域是工作台
- 在对话窗口发一句话，当前会话出现一条带 `【教材工作台 · 页面标题】` 前缀的用户消息

## 卸载

```powershell
cd $env:DSH_HOME\profiles\web
pnpm remove dsh-evs-studio
node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));p.dsh.profile.bundles=p.dsh.profile.bundles.filter(x=>x!=='dsh-evs-studio');fs.writeFileSync('package.json',JSON.stringify(p,null,2)+'\n');"
```

然后重启 DSH。

## 故障排查

| 现象 | 处理 |
|---|---|
| 启动日志没有 `[evs-studio] host plugin ready` | 包未在 `dsh.profile.bundles` 里，或 `pnpm add` 没建立链接；`node -e "import('dsh-evs-studio')"` 应打印 `exports: apply,inject,name` |
| 路由 503「找不到教材目录」 | 设 `DSH_EVS_STUDIO_ROOT` 后重启 |
| 有路由但没有侧栏图标 | 客户端 bundle 未进图：确认 package.json 的 `dsh.client` 还在、`lib/client.js` 存在；检查启动日志有无 client composition 报错 |
| 图标在但面板空白 | 客户端渲染异常：看浏览器控制台 `[evs-studio]` 前缀的报错 |
| 对话按钮显示「未连接输入」 | 当前不在会话视图（空白新会话没有 composer 槽位） |

## 与动态版本的关系

`../host.js` + `../client.js` 是等价的动态插件版本，适合在会话里 5 分钟试装、随时改；
本目录是正式包，适合长期挂载与分发。两者不要同时启用，否则会出现两个「教材工作台」入口。
