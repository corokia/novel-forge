import { eq } from 'drizzle-orm'
import type { AppDatabase } from '../index.ts'
import { chapters, characters, events, relationships, settings } from '../schema.ts'
import type { SearchResponse, SearchResultItem } from '../../../shared/ipc.ts'
import { htmlToText } from './helpers.ts'
import { getNovel } from './novels.ts'

const PER_TYPE_LIMIT = 8

function makeSnippet(text: string, query: string, radius = 36): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  const index = clean.toLowerCase().indexOf(query.toLowerCase())
  if (index < 0) return clean.slice(0, radius * 2)
  const start = Math.max(0, index - radius)
  const end = Math.min(clean.length, index + query.length + radius)
  return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`
}

function scoreOf(primary: string, rest: string, query: string): number {
  const q = query.toLowerCase()
  const p = primary.toLowerCase()
  if (p === q) return 100
  if (p.startsWith(q)) return 80
  if (p.includes(q)) return 60
  if (rest.toLowerCase().includes(q)) return 30
  return 0
}

/** 全局搜索当前小说内的设定、人物、事件、章节与人物关系。 */
export async function searchNovel(
  db: AppDatabase,
  novelId: number,
  rawQuery: string,
): Promise<SearchResponse> {
  await getNovel(db, novelId)
  const query = rawQuery.trim()
  if (!query) return { query: '', items: [] }

  const [settingRows, characterRows, eventRows, chapterRows, relationshipRows] = await Promise.all([
    db.select().from(settings).where(eq(settings.novelId, novelId)),
    db.select().from(characters).where(eq(characters.novelId, novelId)),
    db.select().from(events).where(eq(events.novelId, novelId)),
    db.select().from(chapters).where(eq(chapters.novelId, novelId)),
    db.select().from(relationships).where(eq(relationships.novelId, novelId)),
  ])

  const characterNames = new Map(characterRows.map((row) => [row.id, row.name]))
  const items: SearchResultItem[] = []
  const q = query.toLowerCase()

  // 世界设定
  const settingHits = settingRows
    .map((row) => {
      const rest = [row.category, row.summary, row.content].join('\n')
      return { row, score: scoreOf(row.name, rest, query) }
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, PER_TYPE_LIMIT)
  for (const { row } of settingHits) {
    const matchInContent = row.content.toLowerCase().includes(q)
    items.push({
      type: 'setting',
      id: row.id,
      title: row.name,
      subtitle: `世界设定 · ${row.category}`,
      snippet: matchInContent ? makeSnippet(row.content, query) : makeSnippet(row.summary || row.content, query),
    })
  }

  // 人物
  const characterHits = characterRows
    .map((row) => {
      const rest = [
        row.aliases,
        row.gender,
        row.age,
        row.identity,
        row.faction,
        row.appearance,
        row.personality,
        row.background,
        row.abilities,
        row.possessions,
        row.notes,
      ].join('\n')
      return { row, score: scoreOf(row.name, `${row.aliases}\n${rest}`, query) }
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, PER_TYPE_LIMIT)
  for (const { row } of characterHits) {
    const haystack = [
      row.identity,
      row.faction,
      row.appearance,
      row.personality,
      row.background,
      row.abilities,
      row.possessions,
      row.notes,
    ]
    const field = haystack.find((text) => text.toLowerCase().includes(q))
    items.push({
      type: 'character',
      id: row.id,
      title: row.name,
      subtitle: `人物档案 · ${[row.identity, row.faction].filter(Boolean).join(' / ') || row.currentState}`,
      snippet: field ? makeSnippet(field, query) : makeSnippet(row.aliases || row.identity, query),
    })
  }

  // 剧情事件
  const eventHits = eventRows
    .map((row) => ({
      row,
      score: scoreOf(row.name, [row.storyTime, row.location, row.description].join('\n'), query),
    }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || a.row.timeOrder - b.row.timeOrder)
    .slice(0, PER_TYPE_LIMIT)
  for (const { row } of eventHits) {
    const matchInDesc = row.description.toLowerCase().includes(q)
    items.push({
      type: 'event',
      id: row.id,
      title: row.name,
      subtitle: `剧情事件 · ${[row.storyTime, row.location].filter(Boolean).join(' · ') || '未填写时间地点'}`,
      snippet: matchInDesc
        ? makeSnippet(row.description, query)
        : makeSnippet([row.storyTime, row.location, row.description].join(' '), query),
    })
  }

  // 章节正文
  const chapterHits = chapterRows
    .map((row) => {
      const plain = htmlToText(row.content)
      return { row, plain, score: scoreOf(row.title, plain, query) }
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || b.row.updatedAt - a.row.updatedAt)
    .slice(0, PER_TYPE_LIMIT)
  for (const { row, plain } of chapterHits) {
    items.push({
      type: 'chapter',
      id: row.id,
      title: row.title,
      subtitle: `章节 · ${row.wordCount} 字`,
      snippet: makeSnippet(plain, query),
    })
  }

  // 人物关系
  const relationHits = relationshipRows
    .map((row) => {
      const source = characterNames.get(row.sourceId) ?? '未知人物'
      const target = characterNames.get(row.targetId) ?? '未知人物'
      const title = `${source} → ${target}`
      return { row, source, target, title, score: scoreOf(title, [row.type, row.description].join('\n'), query) }
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, PER_TYPE_LIMIT)
  for (const hit of relationHits) {
    items.push({
      type: 'relationship',
      id: hit.row.id,
      title: hit.title,
      subtitle: `人物关系 · ${hit.row.type}`,
      snippet: makeSnippet(hit.row.description, query),
    })
  }

  return { query, items }
}
