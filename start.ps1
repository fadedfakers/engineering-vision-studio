# start.ps1 — 工程视觉数字教材平台启动脚本（Windows PowerShell）
#
# 用法：
#   powershell -ExecutionPolicy Bypass -File .\start.ps1            # 启动服务并打开编辑器
#   powershell -ExecutionPolicy Bypass -File .\start.ps1 -Chapter   # 打开第0章成品
#   powershell -ExecutionPolicy Bypass -File .\start.ps1 -Static    # 不开服务，直接打开导出的静态网页
#   powershell -ExecutionPolicy Bypass -File .\start.ps1 -NoBrowser # 只启动服务，不打开浏览器
#
# 说明：编辑器是纯静态网页，不需要安装依赖；只有"导出网页 / 预览"需要本地 HTTP 服务。

param(
    [int]$Port = 4173,
    [switch]$Chapter,
    [switch]$Static,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

function Write-Step($text) { Write-Host "[EVS] $text" -ForegroundColor Cyan }
function Fail($text) {
    Write-Host "[EVS] $text" -ForegroundColor Red
    exit 1
}

$exportDir = Join-Path $root 'exports\chapter-00-intro'
$exportIndex = Join-Path $exportDir 'index.html'

# ---------------------------------------------------------------- 直接打开静态站
if ($Static) {
    if (-not (Test-Path $exportIndex)) {
        Fail "找不到导出文件：$exportIndex。请先运行 npm run build 生成。"
    }
    Write-Step "直接打开静态网页（不需要服务器）：$exportIndex"
    Write-Step "交互实验需要 component-library 与 assets 目录保持在该文件同级目录下。"
    if (-not $NoBrowser) { Start-Process $exportIndex }
    exit 0
}

# ---------------------------------------------------------------- 检查 Node
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    Fail "未找到 Node.js。请安装 Node.js 20+（https://nodejs.org），或改用：.\start.ps1 -Static 直接阅读导出网页。"
}

# ---------------------------------------------------------------- 启动本地服务
function Test-EvsServer($p) {
    try {
        $res = Invoke-WebRequest -Uri "http://127.0.0.1:$p/editor/" -UseBasicParsing -TimeoutSec 2
        return ($res.StatusCode -eq 200)
    } catch {
        return $false
    }
}

if (Test-EvsServer $Port) {
    Write-Step "端口 $Port 上已经有平台服务在运行，直接使用。"
} else {
    Write-Step "启动本地服务：http://127.0.0.1:$Port/"
    $serverArgs = @('tools/serve.mjs', "$Port")
    Start-Process -FilePath $node.Source -ArgumentList $serverArgs -WorkingDirectory $root -WindowStyle Normal | Out-Null

    $ready = $false
    for ($i = 0; $i -lt 50; $i++) {
        Start-Sleep -Milliseconds 200
        if (Test-EvsServer $Port) { $ready = $true; break }
    }
    if (-not $ready) {
        Fail "服务启动超时。请手动运行：node tools/serve.mjs $Port（端口被占用时可用 -Port 4174）"
    }
}

$editorUrl = "http://127.0.0.1:$Port/editor/"
$chapterUrl = "http://127.0.0.1:$Port/exports/chapter-00-intro/index.html"

Write-Host ''
Write-Host '  可视化编辑器：' -NoNewline; Write-Host $editorUrl -ForegroundColor Green
Write-Host '  第0章成品：  ' -NoNewline; Write-Host $chapterUrl -ForegroundColor Green
Write-Host '  组件调试页：  ' -NoNewline; Write-Host "http://127.0.0.1:$Port/component-library/camera-model/index.html" -ForegroundColor Green
Write-Host ''
Write-Host '  停止服务：在服务窗口按 Ctrl+C，或关闭该窗口。' -ForegroundColor DarkGray

if (-not $NoBrowser) {
    $target = if ($Chapter) { $chapterUrl } else { $editorUrl }
    Start-Process $target
}
