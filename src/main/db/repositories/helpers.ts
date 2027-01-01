import { eq } from 'drizzle-orm'
import type { AppDatabase } from '../index.ts'
import { novels } from '../schema.ts'

/** 去重并保持原顺序。 */
export function normalizeIds(ids: number[] | undefined): number[] {
  if (!ids) return []
  return [...new Set(ids)]
}

/** 标签规范化：去掉首尾空白与开头的 #，去重、去空。 */
export function normalizeTags(tags: string[] | undefined): string[] {
  if (!tags) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of tags) {
    const tag = raw.trim().replace(/^#+/, '').trim()
    if (!tag || seen.has(tag)) continue
    seen.add(tag)
    result.push(tag)
  }
  return result
}

/**
 * 统计正文字数：去除 HTML 标签与标签之间的空白后，按非空白字符计数。
 * 中文写作场景下，一个汉字 / 标点均计为 1 字。
 */
export function countWords(html: string): number {
  if (!html) return 0
  const text = html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
  return text
    .replace(/\s/g, '')
    .replace(/\u200b/g, '')
    .replace(/\u200c/g, '')
    .replace(/\u200d/g, '')
    .replace(/\ufeff/g, '').length
}

/** HTML 转纯文本（用于搜索摘要、导语）。 */
export function htmlToText(html: string): string {
  if (!html) return ''
  return html
    .replace(/<\/(p|h[1-6]|li|blockquote|div)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** 更新小说自身的 updatedAt，使书库的书卡能反映最近创作动态。 */
export async function touchNovel(db: AppDatabase, novelId: number, now = Date.now()): Promise<void> {
  await db.update(novels).set({ updatedAt: now }).where(eq(novels.id, novelId))
}
