/**
 * check.mjs — 校验 host.js / client.js 能否作为「函数体」被解析。
 *
 * 这两个文件是 DSH 动态插件的函数体（顶层 return 一个 Cordis Plugin），
 * 不能直接用 node 运行，但可以用 new Function 做语法检查。
 *
 * 用法：node dsh-plugin/check.mjs
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const names = ['React', 'ctx', 'host', 'styles', 'console', 'harness', 'btoa', 'atob']
let failed = 0

for (const file of ['host.js', 'client.js']) {
  const source = readFileSync(join(here, file), 'utf8')
  try {
    // 只解析，不执行；参数名与 DSH 求值环境暴露的符号对齐
    // eslint-disable-next-line no-new-func
    new Function(...names, source)
    console.log('✓ ' + file + ' 语法检查通过（' + source.split('\n').length + ' 行）')
  } catch (err) {
    failed += 1
    console.error('✗ ' + file + ' 解析失败：' + err.message)
  }
}

const manifest = JSON.parse(readFileSync(join(here, 'manifest.json'), 'utf8'))
for (const slot of manifest.slots || []) {
  if (!slot.name || !slot.options) {
    failed += 1
    console.error('✗ manifest.json 插槽声明不完整：' + JSON.stringify(slot))
  }
}
if (!failed) console.log('✓ manifest.json 结构正确（' + manifest.slots.length + ' 个插槽，路由 ' + manifest.route.path + '）')
process.exit(failed ? 1 : 0)
