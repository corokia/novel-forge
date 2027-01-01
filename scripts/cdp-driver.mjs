// CDP 驱动库：连接本应用 Electron 渲染进程的 DevTools 端口，
// 提供截图 / 页面求值 / 真实鼠标点击等验证能力。
// 仅用于开发期自动化验证，不参与应用运行时。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const CDP_HTTP = process.env.NF_CDP_HTTP ?? 'http://127.0.0.1:9222'

async function connectCdp() {
  const res = await fetch(`${CDP_HTTP}/json/list`)
  const targets = await res.json()
  const page = targets.find((t) => t.type === 'page' && (t.url.includes('localhost:5173') || t.title.includes('NovelForge')))
  if (!page) {
    throw new Error(`未找到 NovelForge 页面目标: ${JSON.stringify(targets.map((t) => ({ type: t.type, url: t.url, title: t.title })))}`)
  }

  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.onopen = resolve
    ws.onerror = () => reject(new Error('WebSocket 连接失败'))
  })

  let nextId = 1
  const pending = new Map()

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`))
      else resolve(msg.result)
    }
  }

  function send(method, params = {}) {
    const id = nextId++
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })
  }

  await send('Page.enable')
  await send('Runtime.enable')

  return { ws, send }
}

async function evalInPage(send, expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  if (result.exceptionDetails) {
    const desc = result.exceptionDetails.exception?.description ?? result.exceptionDetails.text
    throw new Error(`页面求值异常: ${desc}`)
  }
  return result.result?.value
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function screenshot(send, filePath) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' })
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, Buffer.from(data, 'base64'))
  return filePath
}

/** 获取元素中心坐标（先滚动到可见） */
async function getRect(send, findExpression) {
  return evalInPage(
    send,
    `(() => {
      const el = ${findExpression};
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
    })()`,
  )
}

async function clickAt(send, x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
}

/** 通过可见文本查找可点击元素并真实点击 */
async function clickByText(send, text, tag = '*') {
  const rect = await getRect(
    send,
    `[...document.querySelectorAll('${tag}')].find((el) => el.textContent.trim() === ${JSON.stringify(text)} && el.offsetParent !== null)`,
  )
  if (!rect) throw new Error(`未找到文本为「${text}」的可见元素`)
  await clickAt(send, rect.x, rect.y)
  await sleep(300)
  return rect
}

/** React 受控输入填充（native setter 触发 input 事件） */
async function fillInput(send, selector, value) {
  return evalInPage(
    send,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error('未找到输入框 ' + ${JSON.stringify(selector)});
      const proto = el instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement : window.HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(proto.prototype, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return el.value;
    })()`,
  )
}

/** 页面可访问性概览（近似 dom snapshot）：收集可见按钮/标题/文本 */
async function overview(send) {
  return evalInPage(
    send,
    `(() => {
      const texts = [];
      for (const el of document.querySelectorAll('button,h1,h2,h3,input,textarea,[role=button],[role=dialog]')) {
        if (el.offsetParent === null) continue;
        const label = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'
          ? el.tagName + ':' + (el.value || el.placeholder || '')
          : el.textContent.trim().slice(0, 40);
        if (label) texts.push(el.tagName.toLowerCase() + '|' + label);
      }
      return { title: document.title, body: document.body.innerText.slice(0, 600), elements: texts };
    })()`,
  )
}

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

export { connectCdp, evalInPage, sleep, screenshot, clickAt, clickByText, fillInput, getRect, overview, projectRoot }
