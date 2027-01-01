import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'

export interface OpenedDatabase {
  db: Database.Database
  dbPath: string
}

/**
 * 打开（或创建）SQLite 数据库文件，并设置保证数据安全与外键约束的连接参数。
 * 使用 WAL 模式：已提交的事务在异常退出时不会丢失。
 */
export function openDatabase(dbPath: string): OpenedDatabase {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })

  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 3000')

  return { db, dbPath }
}
