import fs from 'node:fs'
import path from 'node:path'
import type { DatabaseContext } from '../index.ts'
import { IpcError, IpcErrorCode } from '../../ipc/errors.ts'
import type { BackupDto } from '../../../shared/ipc.ts'

const SQLITE_HEADER = 'SQLite format 3\u0000'

export function backupDirectory(dataDir: string): string {
  return path.join(dataDir, 'backups')
}

function timestampName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
    '-',
    String(date.getMilliseconds()).padStart(3, '0'),
  ].join('')
}

function toDto(dataDir: string, filename: string): BackupDto {
  const stat = fs.statSync(path.join(backupDirectory(dataDir), filename))
  return { filename, size: stat.size, createdAt: stat.mtimeMs }
}

export function listBackups(dataDir: string): BackupDto[] {
  const dir = backupDirectory(dataDir)
  fs.mkdirSync(dir, { recursive: true })
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.db') && !name.startsWith('.'))
    .map((filename) => toDto(dataDir, filename))
    .sort((a, b) => b.createdAt - a.createdAt)
}

export function createBackup(context: DatabaseContext, dataDir: string): BackupDto {
  const dir = backupDirectory(dataDir)
  fs.mkdirSync(dir, { recursive: true })
  const filename = `novelforge-${timestampName()}.db`
  const target = path.join(dir, filename)
  // VACUUM INTO 生成一致性快照，不依赖 WAL 文件，可用于完整恢复。
  context.sqlite.pragma('wal_checkpoint(TRUNCATE)')
  context.sqlite.prepare('VACUUM INTO ?').run(target)
  return toDto(dataDir, filename)
}

export function deleteBackup(dataDir: string, filename: string): { filename: string } {
  const dir = backupDirectory(dataDir)
  const target = path.resolve(dir, filename)
  if (path.dirname(target) !== path.resolve(dir)) {
    throw new IpcError(IpcErrorCode.ValidationFailed, '备份文件名不合法')
  }
  if (!fs.existsSync(target)) {
    throw new IpcError(IpcErrorCode.NotFound, `备份文件不存在：${filename}`)
  }
  fs.rmSync(target)
  return { filename }
}

export function restoreBackup(context: DatabaseContext, dataDir: string, filename: string): void {
  const dir = backupDirectory(dataDir)
  const source = path.resolve(dir, filename)
  if (path.dirname(source) !== path.resolve(dir) || !fs.existsSync(source)) {
    throw new IpcError(IpcErrorCode.NotFound, `备份文件不存在：${filename}`)
  }
  // 先校验文件头，避免用非 SQLite 文件覆盖当前数据库。
  const fd = fs.openSync(source, 'r')
  const header = Buffer.alloc(16)
  fs.readSync(fd, header, 0, 16, 0)
  fs.closeSync(fd)
  if (header.toString('utf8') !== SQLITE_HEADER) {
    throw new IpcError(IpcErrorCode.ValidationFailed, '该备份文件已损坏或不是有效的 NovelForge 备份')
  }

  // 覆盖前把当前数据库另存为临时回滚文件，复制失败时自动还原。
  const rollback = path.join(dir, `.rollback-${Date.now()}.db`)
  try {
    context.sqlite.pragma('wal_checkpoint(TRUNCATE)')
    context.sqlite.prepare('VACUUM INTO ?').run(rollback)
  } catch {
    // 当前库可能已异常，仍允许尝试恢复
  }

  context.sqlite.close()
  try {
    fs.rmSync(`${context.dbPath}-wal`, { force: true })
    fs.rmSync(`${context.dbPath}-shm`, { force: true })
    fs.copyFileSync(source, context.dbPath)
  } catch (err) {
    if (fs.existsSync(rollback)) {
      fs.copyFileSync(rollback, context.dbPath)
    }
    throw new IpcError(
      IpcErrorCode.Internal,
      `恢复备份失败：${err instanceof Error ? err.message : String(err)}`,
    )
  } finally {
    fs.rmSync(rollback, { force: true })
  }
}
