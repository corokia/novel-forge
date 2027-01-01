import path from 'node:path'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import type BetterSqlite3 from 'better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import * as schema from './schema.ts'
import { openDatabase } from './client.ts'

export type AppDatabase = ReturnType<typeof drizzle<typeof schema>>

export interface DatabaseContext {
  sqlite: BetterSqlite3.Database
  drizzle: AppDatabase
  dbPath: string
}

/**
 * 初始化应用数据库：打开连接、应用全部迁移。
 * 迁移文件随主进程构建产物一同放置（dist/main/migrations）。
 */
export function initDatabase(dbPath: string): DatabaseContext {
  const { db, dbPath: resolvedPath } = openDatabase(dbPath)

  const drizzleDb = drizzle(db, { schema })
  const migrationsFolder = path.join(import.meta.dirname, 'migrations')
  migrate(drizzleDb, { migrationsFolder })

  return { sqlite: db, drizzle: drizzleDb, dbPath: resolvedPath }
}

/** 关闭数据库连接（在应用退出前调用，确保 WAL 落盘）。 */
export function closeDatabase(context: DatabaseContext | null): void {
  try {
    context?.sqlite.close()
  } catch (err) {
    console.error('[NovelForge] 关闭数据库失败:', err)
  }
}
