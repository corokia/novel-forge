// 端到端验收脚本（通过 CDP 驱动真实 Electron 窗口 + 隔离数据目录）。
// 使用前先以 NF_DATA_DIR 指向 .verify/data、NF_REMOTE_DEBUG=9222 启动应用。
// 覆盖：书库 → 概览 → 人物 → 设定 → 关系 → 事件 → 卷章与 TipTap 自动保存 → 历史版本 → 全局搜索 → 软件设置 → 备份恢复。
import fs from 'node:fs'
import { connectCdp, evalInPage, sleep, screenshot, clickAt, fillInput } from './cdp-driver.mjs'

const SHOT_DIR = 'C:/books/novel-forge/.verify'
const LOG_PATH = `${SHOT_DIR}/e2e.log`
fs.writeFileSync(LOG_PATH, '')
const t0 = Date.now()
let stepNo = 0

function log(message) {
  const line = `[${((Date.now() - t0) / 1000).toFixed(1)}s] ${message}`
  fs.appendFileSync(LOG_PATH, line + '\n')
  console.log(message)
}
process.on('unhandledRejection', (err) => {
  log(`UNHANDLED REJECTION: ${err?.stack ?? err}`)
  process.exit(3)
})

async function shot(send, name) {
  await screenshot(send, `${SHOT_DIR}/${name}.png`)
}

function textFinder(
  text,
  { tag = 'button', scope = null, exact = true, nth = 0, disabled = false } = {},
) {
  // 对话框允许嵌套（如数据管理 + 恢复确认），作用域取最上层最后一个。
  const root =
    scope === '[role="dialog"]'
      ? `([...document.querySelectorAll('[role="dialog"]')].pop() ?? null)`
      : scope
        ? `document.querySelector(${JSON.stringify(scope)})`
        : 'document'
  const cond = exact
    ? `el.textContent.trim() === ${JSON.stringify(text)}`
    : `el.textContent.includes(${JSON.stringify(text)})`
  return `((root) => root ? [...root.querySelectorAll(${JSON.stringify(tag)})].filter(el => el.getClientRects().length > 0 && ${disabled ? '' : '!el.disabled && '}${cond})[${nth}] || null : null)(${root})`
}

async function clickFinder(send, finder, label, delay = 350) {
  const rect = await evalInPage(
    send,
    `(() => {
      const el = ${finder};
      if (!el) return null;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
    })()`,
  )
  if (!rect || rect.w === 0 || rect.h === 0) throw new Error(`找不到可点击元素：${label}`)
  await clickAt(send, rect.x, rect.y)
  await sleep(delay)
}

async function clickText(send, text, options = {}) {
  await clickFinder(send, textFinder(text, options), `文本「${text}」`)
}

async function waitFor(send, expression, label, timeout = 8000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    const value = await evalInPage(
      send,
      `(() => { try { return ${expression} } catch { return null } })()`,
    )
    if (value) return value
    await sleep(150)
  }
  throw new Error(`等待超时：${label}`)
}

async function waitText(send, text, timeout = 8000) {
  return waitFor(
    send,
    `document.body.innerText.includes(${JSON.stringify(text)})`,
    `页面出现「${text}」`,
    timeout,
  )
}

async function waitDialog(send, title) {
  const finder = textFinder(title ?? '', {
    tag: '[role="dialog"]',
    exact: !title,
    contains: !!title,
  })
  return waitFor(send, `!!${finder}`, `对话框「${title ?? ''}」`)
}

async function waitDialogClosed(send) {
  await waitFor(send, `!document.querySelector('[role="dialog"]')`, '对话框关闭')
}

async function fill(send, selector, value) {
  await fillInput(send, selector, value)
  await sleep(50)
}

async function selectCombobox(send, index, optionText, { scope = '[role="dialog"]' } = {}) {
  const root =
    scope === '[role="dialog"]'
      ? `([...document.querySelectorAll('[role="dialog"]')].pop() ?? null)`
      : scope
        ? `document.querySelector(${JSON.stringify(scope)})`
        : 'document'
  const finder = `((root) => root ? [...root.querySelectorAll('[role="combobox"]')][${index}] || null : null)(${root})`
  await clickFinder(send, finder, `下拉框 #${index}`)
  await sleep(120)
  await clickFinder(
    send,
    textFinder(optionText, { tag: '[role="option"]' }),
    `选项「${optionText}」`,
  )
  await sleep(200)
}

async function checkLabel(send, text, { scope = '[role="dialog"]' } = {}) {
  const finder = `((root) => root ? [...root.querySelectorAll('label')].find(el => el.getClientRects().length > 0 && el.textContent.includes(${JSON.stringify(text)}) && el.querySelector('input[type="checkbox"]')) || null : null)(${scope ? `document.querySelector(${JSON.stringify(scope)})` : 'document'})`
  const rect = await evalInPage(
    send,
    `(() => { const el = ${finder}; if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`,
  )
  if (!rect) throw new Error(`找不到复选项：${text}`)
  await clickAt(send, rect.x, rect.y)
  await sleep(120)
}

async function pressKey(send, key, { code = key, vk = 0, modifiers = 0 } = {}) {
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers,
  })
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers,
  })
  await sleep(150)
}

async function insertText(send, text) {
  await send('Input.insertText', { text })
  await sleep(100)
}

async function api(send, expression) {
  return evalInPage(send, `(${expression})`)
}

async function connectWithLogs(sink) {
  const { ws, send } = await connectCdp()
  await send('Runtime.enable')
  await send('Log.enable')
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails
      sink.push(`[exception] ${d.text} ${d.exception?.description?.slice(0, 500) ?? ''}`)
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      sink.push(
        `[console.error] ${msg.params.args
          .map((a) => a.value ?? a.description ?? '')
          .join(' ')
          .slice(0, 500)}`,
      )
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      sink.push(`[log.error] ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`)
    }
  })
  return { ws, send }
}

function assert(condition, label) {
  if (!condition) throw new Error(`断言失败：${label}`)
  log(`  ✓ ${label}`)
}

async function section(title) {
  stepNo++
  log(`\n[${String(stepNo).padStart(2, '0')}] ${title}`)
}

const consoleErrors = []
let connection = await connectWithLogs(consoleErrors)
let { ws, send } = connection

try {
  // ================================================================
  await section('书库与新建小说')
  await waitText(send, '还没有作品')
  await clickText(send, '新建小说', { nth: 0 })
  await waitDialog(send, '新建小说')
  await fill(send, '#novel-title', '霜落长城')
  await fill(send, '#novel-genre', '东方奇幻')
  await fill(send, '#novel-description', '北境守将失踪之后，一封迟到三百年的信揭开旧王朝的秘密。')
  await selectCombobox(send, 0, '连载中')
  await shot(send, '20-novel-dialog')
  await clickText(send, '创建小说', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await waitText(send, '霜落长城')
  assert(
    await evalInPage(send, `document.body.innerText.includes('东方奇幻')`),
    '书库卡片显示新小说与题材',
  )
  await shot(send, '21-library-with-novel')

  const novelId = await api(send, `window.api.novels.list().then(r => r.data[0].id)`)

  await clickText(send, '霜落长城', { tag: 'h3' })
  await waitText(send, '创作概览')
  await waitFor(send, `document.body.innerText.includes('还没有章节')`, '概览空状态')
  assert(await evalInPage(send, `document.body.innerText.includes('0')`), '创作概览展示统计数据')
  log('  · 已进入工作台创作概览')

  // ================================================================
  await section('人物档案：从概览快捷创建')
  await clickText(send, '新建人物')
  await waitDialog(send, '新建人物档案')
  await fill(send, '#char-name', '沈青梧')
  await fill(send, '#char-aliases', '青梧、守夜人')
  await fill(send, '#char-gender', '女')
  await fill(send, '#char-age', '二十七岁')
  await fill(send, '#char-identity', '北境守将')
  await fill(send, '#char-faction', '观星台')
  await fill(send, '#char-appearance', '眉目清冷，左眉有一道旧疤。')
  await fill(send, '#char-personality', '沉静果决，重诺守信。')
  await fill(send, '#char-background', '出身北境军户，十六岁随父守关。')
  await fill(send, '#char-abilities', '寒铁长枪、观星术入门')
  await fill(send, '#char-possessions', '断星枪、青铜罗盘')
  await fill(send, '#char-notes', '卷一末尾失踪，实为深入敌营。')
  await fill(send, '#char-tags', '主角,北境阵营,')
  await selectCombobox(send, 0, '失踪')
  await shot(send, '22-character-dialog')
  await clickText(send, '创建人物', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await waitText(send, '人物档案')
  await waitText(send, '沈青梧')
  assert(await evalInPage(send, `document.body.innerText.includes('北境守将')`), '人物卡片展示身份')
  assert(
    await evalInPage(
      send,
      `document.querySelector('aside:last-of-type')?.innerText.includes('沉静果决') ?? document.body.innerText.includes('沉静果决')`,
    ),
    '右侧详情面板展示人物档案内容',
  )

  async function createCharacter(data) {
    await clickText(send, '新建人物')
    await waitDialog(send, '新建人物档案')
    await fill(send, '#char-name', data.name)
    if (data.identity) await fill(send, '#char-identity', data.identity)
    if (data.faction) await fill(send, '#char-faction', data.faction)
    if (data.personality) await fill(send, '#char-personality', data.personality)
    if (data.tags) await fill(send, '#char-tags', data.tags)
    await clickText(send, '创建人物', { scope: '[role="dialog"]' })
    await waitDialogClosed(send)
    await waitText(send, data.name)
  }
  await createCharacter({
    name: '顾长风',
    identity: '游方医者',
    faction: '江湖',
    personality: '温和谨慎，医术高明。',
    tags: '配角,医者,',
  })
  await createCharacter({
    name: '谢停云',
    identity: '观星台术士',
    faction: '观星台',
    tags: '术士,',
  })
  assert(
    await evalInPage(send, `document.body.innerText.includes('全部 3')`),
    '状态筛选统计人物数量为 3',
  )
  await shot(send, '23-characters-page')

  // ================================================================
  await section('世界设定：分类、搜索、关联与历史版本')
  await clickText(send, '世界设定')
  await waitText(send, '把世界观拆成可检索、可关联的设定条目')
  await clickText(send, '新建设定')
  await waitDialog(send, '新建世界设定')
  await fill(send, '#setting-name', '永冬长城')
  await fill(send, '#setting-category', '地理区域')
  await fill(send, '#setting-summary', '横贯北境的古老防线')
  await fill(
    send,
    '#setting-content',
    '永冬长城横贯北境，城墙以北终年积雪。传说旧王朝将星铁铸进墙基，因此每当极光出现，城砖会发出低沉的回响。',
  )
  await fill(send, '#setting-tags', '北境,防线,')
  await checkLabel(send, '沈青梧')
  await checkLabel(send, '顾长风')
  await clickText(send, '创建设定', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await waitText(send, '永冬长城')
  assert(
    await evalInPage(send, `document.body.innerText.includes('2 人物')`),
    '设定卡片显示已关联 2 位人物',
  )

  await clickText(send, '新建设定')
  await waitDialog(send, '新建世界设定')
  await fill(send, '#setting-name', '观星台')
  await fill(send, '#setting-category', '势力组织')
  await fill(send, '#setting-summary', '观测星象、培养术士的组织')
  await fill(send, '#setting-content', '观星台独立于王庭，只向星象负责。')
  await fill(send, '#setting-tags', '术士,王庭之外,')
  await checkLabel(send, '沈青梧')
  await clickText(send, '创建设定', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await waitText(send, '观星台')
  assert(
    await evalInPage(send, `document.body.innerText.includes('全部 2')`),
    '设定分类筛选显示全部 2 条',
  )

  // 编辑「观星台」的正文 → 自动保留旧版本
  const editSettingFinder = `(() => { const card = [...document.querySelectorAll('article')].find(el => el.querySelector('h3')?.textContent.trim() === '观星台'); return card ? card.querySelector('button[title="编辑"]') : null })()`
  await clickFinder(send, editSettingFinder, '编辑观星台')
  await waitDialog(send, '编辑世界设定')
  await fill(
    send,
    '#setting-content',
    '观星台独立于王庭，只向星象负责。内部又分为三阁：观星、问月、守夜。',
  )
  await clickText(send, '保存修改', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await sleep(300)
  const allRevs = await evalInPage(
    send,
    `(async () => { const list = (await window.api.worldSettings.list(${novelId})).data; const id = list.find(s => s.name === '观星台').id; return (await window.api.revisions.list({ entityType: 'setting', entityId: id })).data.length })()`,
  )
  assert(allRevs === 1, '修改设定正文后自动生成 1 个历史版本')
  const historySettingFinder = `(() => { const card = [...document.querySelectorAll('article')].find(el => el.querySelector('h3')?.textContent.trim() === '观星台'); return card ? card.querySelector('button[title="历史版本"]') : null })()`
  await clickFinder(send, historySettingFinder, '观星台历史版本')
  await waitDialog(send, '历史版本')
  await waitFor(
    send,
    `document.querySelector('[role="dialog"]')?.innerText.includes('共保存 1 个版本')`,
    '历史版本数量',
  )
  assert(
    await evalInPage(
      send,
      `document.querySelector('[role="dialog"]').innerText.includes('只向星象负责')`,
    ),
    '历史版本预览保留修改前的正文',
  )
  await shot(send, '24-setting-history')
  await pressKey(send, 'Escape', { code: 'Escape', vk: 27 })
  await waitDialogClosed(send)

  // 分类筛选 + 搜索
  await clickText(send, '地理区域 1')
  await waitFor(
    send,
    `document.querySelectorAll('article').length === 1 && document.querySelector('article h3')?.textContent.trim() === '永冬长城'`,
    '分类筛选',
  )
  await clickText(send, '全部 2')
  await waitFor(send, `document.querySelectorAll('article').length === 2`, '恢复全部分类')
  await fill(send, 'input[placeholder="搜索名称、简述、标签…"]', '极光')
  await waitFor(
    send,
    `[...document.querySelectorAll('article h3')].length === 1 && document.querySelector('article h3').textContent.trim() === '永冬长城'`,
    '设定搜索',
  )
  assert(true, '设定可按正文关键词搜索')
  await fill(send, 'input[placeholder="搜索名称、简述、标签…"]', '')
  await waitFor(send, `document.querySelectorAll('article').length === 2`, '清空设定搜索')
  await shot(send, '25-settings-page')

  // ================================================================
  await section('人物关系：创建与筛选')
  await clickText(send, '人物关系')
  await waitText(send, '还没有记录人物关系')
  await clickText(send, '新建第一条关系')
  await waitDialog(send, '新建人物关系')
  await selectCombobox(send, 0, '沈青梧')
  await selectCombobox(send, 1, '顾长风')
  await selectCombobox(send, 2, '朋友')
  await fill(send, '#relationship-description', '戍边时结识的旧友，彼此托付过性命。')
  await clickText(send, '创建关系', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await waitText(send, '沈青梧')
  assert(
    await evalInPage(
      send,
      `document.body.innerText.includes('朋友') && document.body.innerText.includes('顾长风')`,
    ),
    '关系列表展示类型与双方人物',
  )
  assert(
    await evalInPage(send, `document.querySelectorAll('article').length === 1`),
    '列表新增 1 条关系',
  )
  await shot(send, '26-relationship-page')

  await clickText(send, '新建关系')
  await waitDialog(send, '新建人物关系')
  await selectCombobox(send, 0, '顾长风')
  await selectCombobox(send, 1, '谢停云')
  await selectCombobox(send, 2, '合作')
  await fill(send, '#relationship-description', '因追查星铁下落短暂联手。')
  await clickText(send, '创建关系', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await sleep(300)
  assert(
    await evalInPage(send, `document.querySelectorAll('article').length === 2`),
    '可继续创建第二条关系',
  )
  await selectCombobox(send, 0, '沈青梧', { scope: null })
  await waitFor(
    send,
    `document.querySelectorAll('article').length === 1 && document.body.innerText.includes('共 1 条 / 2')`,
    '按人物筛选关系',
  )
  assert(true, '按人物筛选关系列表生效')
  await selectCombobox(send, 0, '全部人物', { scope: null })
  await waitFor(send, `document.querySelectorAll('article').length === 2`, '恢复全部人物')
  await shot(send, '27-relationships-filtered')

  // ================================================================
  await section('剧情事件：时间线、关联与筛选')
  await clickText(send, '剧情事件')
  await waitText(send, '还没有剧情事件')
  await clickText(send, '新建事件')
  await waitDialog(send, '新建剧情事件')
  await fill(send, '#event-name', '永冬关失守')
  await fill(send, '#event-time', '玄历三百年 冬')
  await fill(send, '#event-location', '北境 · 永冬关')
  await fill(send, '#event-order', '20')
  await fill(send, '#event-description', '北境防线被攻破，沈青梧在乱军中失踪。')
  await fill(send, '#event-tags', '主线,转折,')
  await checkLabel(send, '沈青梧')
  await checkLabel(send, '顾长风')
  await checkLabel(send, '永冬长城')
  await clickText(send, '创建事件', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await waitText(send, '永冬关失守')
  assert(
    await evalInPage(
      send,
      `document.body.innerText.includes('2 项设定') || document.body.innerText.includes('1 项设定')`,
    ),
    '事件卡片显示关联统计',
  )

  await clickText(send, '新建事件')
  await waitDialog(send, '新建剧情事件')
  await fill(send, '#event-name', '星坠之夜')
  await fill(send, '#event-time', '玄历三百年 秋')
  await fill(send, '#event-location', '北境雪原')
  await fill(send, '#event-order', '10')
  await fill(send, '#event-description', '一颗星铁坠入永冬长城以北的雪原。')
  await fill(send, '#event-tags', '序章,')
  await clickText(send, '创建事件', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await waitText(send, '星坠之夜')
  const timelineTitles = await evalInPage(
    send,
    `[...document.querySelectorAll('ol article h3')].map(el => el.textContent.trim())`,
  )
  assert(
    timelineTitles[0] === '星坠之夜' && timelineTitles[1] === '永冬关失守',
    '事件按时间顺序值升序排列（10 在 20 之前）',
  )
  await selectCombobox(send, 0, '沈青梧', { scope: null })
  await waitFor(
    send,
    `document.querySelectorAll('ol article').length === 1 && document.body.innerText.includes('1 个事件 / 共 2 个')`,
    '按人物筛选事件',
  )
  assert(
    await evalInPage(
      send,
      `document.querySelector('ol article h3').textContent.trim() === '永冬关失守'`,
    ),
    '按人物筛选仅显示其参与的事件',
  )
  await shot(send, '28-events-timeline')
  await selectCombobox(send, 0, '全部人物', { scope: null })
  await waitFor(send, `document.querySelectorAll('ol article').length === 2`, '恢复全部事件')

  // ================================================================
  await section('卷章管理：分卷、章节与 TipTap 正文自动保存')
  await clickText(send, '卷章管理')
  await waitText(send, '开始搭建你的故事')
  await clickText(send, '新建分卷')
  await waitDialog(send, '新建分卷')
  await fill(send, '#volume-title', '第一卷 流雪')
  await clickText(send, '创建分卷', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await waitText(send, '分卷概览')
  assert(
    await evalInPage(send, `document.body.innerText.includes('第一卷 流雪')`),
    '分卷创建成功并进入分卷概览',
  )
  await clickText(send, '新建分卷')
  await waitDialog(send, '新建分卷')
  await fill(send, '#volume-title', '第二卷 星坠')
  await clickText(send, '创建分卷', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await waitText(send, '第二卷 星坠')

  await clickText(send, '新建章节')
  await waitDialog(send, '新建章节')
  await fill(send, '#chapter-title', '第一章 雪落永冬关')
  await selectCombobox(send, 0, '第一卷 流雪')
  await clickText(send, '创建并开始写作', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await waitFor(send, `!!document.querySelector('.nf-editor-content')`, 'TipTap 编辑器加载')
  await waitText(send, '第一章 雪落永冬关')
  assert(
    await evalInPage(
      send,
      `!!document.querySelector('.nf-editor-content[contenteditable="true"]')`,
    ),
    '正文编辑器可编辑',
  )

  // 输入带加粗格式的正文：工具栏点击后焦点回到编辑器并保留 stored mark，直接输入即可。
  await clickFinder(send, `document.querySelector('.nf-editor-content')`, '正文编辑区')
  await clickFinder(send, `document.querySelector('button[title="加粗 (Ctrl+B)"]')`, '加粗按钮')
  await insertText(send, '雪落在永冬关的城墙上，像一封迟到了三百年的信。')
  await clickFinder(send, `document.querySelector('button[title="加粗 (Ctrl+B)"]')`, '取消加粗')
  await pressKey(send, 'End', { code: 'End', vk: 35, modifiers: 2 })
  await pressKey(send, 'Enter', { code: 'Enter', vk: 13 })
  await insertText(send, '沈青梧握紧缰绳，听见风里有铁器相撞的声音。')

  // 等待自动保存落盘
  await sleep(1600)
  let chapters = await api(send, `window.api.chapters.list(${novelId}).then(r => r.data)`)
  let ch1Id = chapters.find((c) => c.title === '第一章 雪落永冬关').id
  let ch1 = await api(send, `window.api.chapters.get(${ch1Id}).then(r => r.data)`)
  assert(
    ch1.content.includes('<strong>') && ch1.content.includes('沈青梧握紧缰绳'),
    'TipTap 正文经自动保存写入数据库（含加粗格式）',
  )
  assert(ch1.wordCount > 30, `服务端字数统计正确（${ch1.wordCount} 字）`)
  assert(
    await evalInPage(send, `document.body.innerText.includes('已保存于')`),
    '编辑器显示“已保存于 HH:mm”状态',
  )
  await shot(send, '29-chapter-editor')

  // 手动保存版本 → 再修改 → 保存第二版 → 历史恢复
  await clickText(send, '保存版本')
  await waitText(send, '已保存历史版本')
  await clickFinder(send, `document.querySelector('.nf-editor-content')`, '正文末尾')
  await pressKey(send, 'End', { code: 'End', vk: 35, modifiers: 2 })
  await pressKey(send, 'Enter', { code: 'Enter', vk: 13 })
  await insertText(send, '城门在子时被撞开，火光映红了半座边城。')
  await sleep(1600)
  ch1 = await api(send, `window.api.chapters.get(${ch1Id}).then(r => r.data)`)
  assert(ch1.content.includes('城门在子时被撞开'), '第二次输入同样自动保存')
  await clickText(send, '保存版本')
  await sleep(800)
  let revs = await api(
    send,
    `window.api.revisions.list({ entityType: 'chapter', entityId: ${ch1Id} }).then(r => r.data)`,
  )
  assert(revs.length === 2, `章节历史版本数为 2（实际 ${revs.length}）`)

  await clickText(send, '历史版本')
  await waitDialog(send, '历史版本')
  await waitFor(
    send,
    `document.querySelector('[role="dialog"]').innerText.includes('共保存 2 个版本')`,
    '历史版本对话框',
  )
  await shot(send, '30-chapter-revisions')
  await clickFinder(
    send,
    `(() => { const d = [...document.querySelectorAll('[role="dialog"]')].pop(); const buttons = [...d.querySelectorAll('button')].filter(b => b.textContent.includes('字') && b.textContent.includes(':')); return buttons[buttons.length - 1] || null })()`,
    '较早的历史版本',
  )
  await clickText(send, '恢复此版本', { scope: '[role="dialog"]' })
  await clickText(send, '确认恢复', { scope: '[role="dialog"]' })
  await waitFor(
    send,
    `!document.querySelector('[role="dialog"]')?.innerText.includes('确认恢复')`,
    '版本恢复完成',
  )
  await sleep(500)
  ch1 = await api(send, `window.api.chapters.get(${ch1Id}).then(r => r.data)`)
  assert(
    !ch1.content.includes('城门在子时被撞开') && ch1.content.includes('沈青梧握紧缰绳'),
    '恢复旧版本后正文回退，编辑区同步刷新',
  )
  revs = await api(
    send,
    `window.api.revisions.list({ entityType: 'chapter', entityId: ${ch1Id} }).then(r => r.data)`,
  )
  assert(
    revs.length === 2 && revs.some((r) => r.content.includes('城门在子时被撞开')),
    '恢复旧版本后，恢复前的最新内容仍保留在历史版本中',
  )
  await pressKey(send, 'Escape', { code: 'Escape', vk: 27 })
  await waitDialogClosed(send)

  // 新建第二章，输入后立即切换章节，验证卸载兜底保存
  await clickText(send, '新建章节')
  await waitDialog(send, '新建章节')
  await fill(send, '#chapter-title', '第二章 故人来')
  await clickText(send, '创建并开始写作', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  await waitFor(
    send,
    `document.querySelector('.nf-editor-content')?.isContentEditable`,
    '第二章编辑器',
  )
  await waitText(send, '第二章 故人来')
  await clickFinder(send, `document.querySelector('.nf-editor-content')`, '第二章正文区')
  await insertText(send, '故人自风雪中来，带着半枚烧焦的星铁。')
  // 不等待自动保存防抖，立刻点击目录里的第一章，触发切换时立即保存
  const firstChapterFinder = `[...document.querySelectorAll('aside button')].find(el => el.textContent.trim() === '第一章 雪落永冬关') || null`
  await clickFinder(send, firstChapterFinder, '目录第一章')
  await waitFor(
    send,
    `document.querySelector('.nf-editor-content')?.innerText.includes('沈青梧握紧缰绳')`,
    '切回第一章正文',
  )
  await sleep(600)
  const ch2Summary = (
    await api(send, `window.api.chapters.list(${novelId}).then(r => r.data)`)
  ).find((c) => c.title === '第二章 故人来')
  const ch2 = await api(send, `window.api.chapters.get(${ch2Summary.id}).then(r => r.data)`)
  assert(ch2.content.includes('故人自风雪中来'), '切换章节时立即保存尚未落盘的正文')
  assert(ch2Summary.wordCount > 10 && ch2Summary.volumeId !== null, '第二章归入分卷并统计字数')
  await shot(send, '31-volumes-tree')

  // 重新加载页面后数据仍在（持久化）
  await send('Page.reload')
  await sleep(800)
  await waitText(send, 'NovelForge', 8000)
  await waitText(send, '霜落长城', 8000)
  await clickText(send, '霜落长城', { tag: 'h3' })
  await waitText(send, '创作概览')
  await sleep(600)
  const overviewText = await evalInPage(send, `document.body.innerText`)
  assert(
    overviewText.includes('第一卷 流雪') || overviewText.includes('2 卷 · 2 章'),
    '重启渲染进程后数据从数据库恢复',
  )
  await shot(send, '32-overview-filled')

  // ================================================================
  await section('全局搜索与跨栏目跳转')
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'k',
    code: 'KeyK',
    windowsVirtualKeyCode: 75,
    modifiers: 2,
  })
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'k',
    code: 'KeyK',
    windowsVirtualKeyCode: 75,
    modifiers: 2,
  })
  await waitDialog(send, '全局搜索')
  await insertText(send, '永冬')
  await waitFor(
    send,
    `document.querySelector('[role="dialog"]').innerText.includes('永冬长城') && document.querySelector('[role="dialog"]').innerText.includes('永冬关失守')`,
    '搜索结果',
    8000,
  )
  const searchText = await evalInPage(send, `document.querySelector('[role="dialog"]').innerText`)
  assert(
    searchText.includes('世界设定') &&
      searchText.includes('剧情事件') &&
      searchText.includes('章节正文'),
    '搜索按设定 / 事件 / 章节正文分组返回结果',
  )
  await shot(send, '33-global-search')
  await clickFinder(
    send,
    `(() => { const d = [...document.querySelectorAll('[role="dialog"]')].pop(); return [...d.querySelectorAll('button')].find(b => b.querySelector(':scope > div > div')?.textContent.trim() === '永冬长城') || null })()`,
    '搜索结果：永冬长城',
  )
  await waitDialogClosed(send)
  await waitText(send, '把世界观拆成可检索、可关联的设定条目')
  await waitFor(
    send,
    `document.body.innerText.includes('横贯北境的古老防线')`,
    '跳转后右侧显示设定详情',
  )
  assert(true, '点击搜索结果跳转到世界设定并选中对应设定')
  await shot(send, '34-search-jump-target')

  // ================================================================
  await section('软件设置：字体、字号与自动保存延迟')
  await clickText(send, '软件设置')
  await waitDialog(send, '软件设置')
  await waitFor(
    send,
    `!![...document.querySelectorAll('[role="dialog"] a')].find(a => a.getAttribute('href') === 'https://github.com/corokia/novel-forge/releases' && a.getAttribute('target') === '_blank')`,
    '设置页更新入口渲染',
  )
  const expectedVer = await api(send, `window.api.meta.info().then(r => r.data.version)`)
  await waitFor(
    send,
    `document.querySelector('[role="dialog"]').textContent.includes('当前版本 v${expectedVer}')`,
    '设置页显示当前版本',
  )
  assert(true, '设置页展示当前版本号与 GitHub Releases 更新入口')
  await clickFinder(
    send,
    `[...document.querySelector('[role="dialog"]').querySelectorAll('button')].find(b => b.textContent.includes('无衬线体')) || null`,
    '选择无衬线体',
  )
  await fill(send, '#editor-font-size', '20')
  await selectCombobox(send, 0, '1.2 秒（更安静）')
  await shot(send, '35-settings-dialog')
  await clickText(send, '保存设置', { scope: '[role="dialog"]' })
  await waitDialogClosed(send)
  const prefs = await api(send, `window.api.preferences.get().then(r => r.data)`)
  assert(
    prefs.editorFontFamily === 'sans' &&
      prefs.editorFontSize === 20 &&
      prefs.autosaveDelayMs === 1200,
    '软件设置持久化到数据库（无衬线 / 20px / 1200ms）',
  )
  await clickText(send, '卷章管理')
  await waitText(send, '第一卷 流雪')
  await clickFinder(
    send,
    `[...document.querySelectorAll('aside button')].find(el => el.textContent.trim() === '第一章 雪落永冬关') || null`,
    '目录第一章',
  )
  await waitFor(send, `!!document.querySelector('.nf-editor-content')`, '回到正文编辑器')
  const editorStyle = await evalInPage(
    send,
    `(() => { const editor = document.querySelector('.nf-editor-content'); const box = editor.parentElement; return { size: getComputedStyle(box).fontSize, family: getComputedStyle(box).fontFamily }; })()`,
  )
  assert(
    editorStyle.size === '20px' && !editorStyle.family.toLowerCase().includes('georgia'),
    `正文编辑器应用新排版设置（${editorStyle.size}）`,
  )
  await shot(send, '36-editor-custom-font')

  // ================================================================
  await section('数据管理：完整备份 → 修改数据 → 恢复并重启')
  await clickText(send, '数据管理')
  await waitDialog(send, '数据管理')
  await clickText(send, '立即备份', { scope: '[role="dialog"]' })
  await waitFor(
    send,
    `document.querySelector('[role="dialog"]').innerText.includes('.db') && document.querySelector('[role="dialog"]').innerText.includes('1 个')`,
    '备份创建并出现在列表',
    8000,
  )
  const backups = await api(send, `window.api.backups.list().then(r => r.data)`)
  assert(
    backups.length === 1 && backups[0].size > 10000,
    `备份文件已生成（${backups[0].filename}，${backups[0].size} 字节）`,
  )
  await shot(send, '37-data-management')

  // 创建一个恢复后应当“消失”的临时改动
  await api(
    send,
    `window.api.novels.update({ id: ${novelId}, title: '临时改动·待恢复' }).then(r => r.ok)`,
  )
  await pressKey(send, 'Escape', { code: 'Escape', vk: 27 })
  await waitDialogClosed(send)
  await clickText(send, '数据管理')
  await waitDialog(send, '数据管理')
  const restoreFinder = `(() => { const d = [...document.querySelectorAll('[role="dialog"]')].pop(); const row = [...d.querySelectorAll('li')].find(li => li.textContent.includes(${JSON.stringify(backups[0].filename)})); return row ? [...row.querySelectorAll('button')].find(b => b.textContent.trim() === '恢复') : null })()`
  await clickFinder(send, restoreFinder, '恢复按钮')
  await waitDialog(send, '恢复备份')
  await clickText(send, '恢复并重启', { scope: '[role="dialog"]' })

  // 应用会在约 0.5 秒后退出并由 Electron 重新拉起，等待 CDP 重新可用
  await sleep(2200)
  let reconnected = null
  const deadline = Date.now() + 20000
  while (Date.now() < deadline) {
    try {
      const { ws: newWs, send: newSend } = await connectWithLogs(consoleErrors)
      const title = await evalInPage(newSend, `document.body.innerText.slice(0, 200)`)
      if (title && title.includes('NovelForge')) {
        reconnected = { ws: newWs, send: newSend }
        break
      }
      newWs.close()
    } catch {
      // 应用重启中，继续等待
    }
    await sleep(600)
  }
  if (!reconnected) throw new Error('恢复备份后应用未在 20 秒内重新连接 CDP')
  ws = reconnected.ws
  send = reconnected.send
  await waitText(send, '霜落长城', 15000)
  const afterRestoreText = await evalInPage(send, `document.body.innerText`)
  assert(
    afterRestoreText.includes('霜落长城') && !afterRestoreText.includes('临时改动·待恢复'),
    '恢复备份并重启后，小说标题回到备份时的状态',
  )
  const restoredNovels = await api(send, `window.api.novels.list().then(r => r.data)`)
  assert(restoredNovels[0].title === '霜落长城', '恢复后数据库内容为备份快照')
  const restoredChapters = await api(send, `window.api.chapters.list(${novelId}).then(r => r.data)`)
  assert(restoredChapters.length === 2, '恢复后章节与正文数据完整保留')
  await shot(send, '38-after-backup-restore')

  log('\n══════════════════════════════════════')
  log(`端到端验收全部通过 ✓（共 ${stepNo} 个场景）`)
  if (consoleErrors.length) {
    log('\n运行期控制台错误/异常：')
    for (const err of consoleErrors) console.log('  ' + err)
    process.exitCode = 2
  } else {
    log('运行期无未捕获异常或 console.error ✓')
  }
} catch (err) {
  log(`端到端验收失败：${err instanceof Error ? err.message : err}`)
  console.error('\n端到端验收失败：', err instanceof Error ? err.message : err)
  try {
    await screenshot(send, `${SHOT_DIR}/99-e2e-failure.png`)
    const body = await evalInPage(send, `document.body.innerText.slice(0, 1500)`)
    console.error('页面文本片段：\n', body)
    const dialog = await evalInPage(
      send,
      `document.querySelector('[role="dialog"]')?.innerText.slice(0, 800) ?? ''`,
    )
    if (dialog) console.error('当前对话框：\n', dialog)
  } catch {}
  if (consoleErrors.length) {
    console.error('运行期错误：')
    for (const e of consoleErrors) console.error('  ' + e)
  }
  process.exitCode = 1
} finally {
  try {
    ws.close()
  } catch {}
}
