import { eq, inArray } from 'drizzle-orm'
import type { AppDatabase } from '../index.ts'
import { appSettings } from '../schema.ts'
import { DefaultPreferences, type AppPreferences } from '../../../shared/ipc.ts'

const KEYS = ['editorFontFamily', 'editorFontSize', 'autosaveDelayMs'] as const

export async function getPreferences(db: AppDatabase): Promise<AppPreferences> {
  const rows = await db.select().from(appSettings).where(inArray(appSettings.key, KEYS))
  const result: AppPreferences = { ...DefaultPreferences }
  for (const row of rows) {
    try {
      const value: unknown = JSON.parse(row.value)
      if (row.key === 'editorFontFamily' && (value === 'serif' || value === 'sans')) {
        result.editorFontFamily = value
      } else if (
        row.key === 'editorFontSize' &&
        typeof value === 'number' &&
        value >= 12 &&
        value <= 28
      ) {
        result.editorFontSize = Math.round(value)
      } else if (
        row.key === 'autosaveDelayMs' &&
        typeof value === 'number' &&
        value >= 300 &&
        value <= 3000
      ) {
        result.autosaveDelayMs = Math.round(value)
      }
    } catch {
      // 忽略损坏的旧配置，回退到默认值
    }
  }
  return result
}

export async function setPreferences(
  db: AppDatabase,
  patch: Partial<AppPreferences>,
): Promise<AppPreferences> {
  for (const key of KEYS) {
    const value = patch[key]
    if (value === undefined) continue
    const serialized = JSON.stringify(value)
    const existing = await db.select().from(appSettings).where(eq(appSettings.key, key)).limit(1)
    if (existing[0]) {
      await db.update(appSettings).set({ value: serialized }).where(eq(appSettings.key, key))
    } else {
      await db.insert(appSettings).values({ key, value: serialized })
    }
  }
  return getPreferences(db)
}
