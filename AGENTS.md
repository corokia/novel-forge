# AGENTS.md

本文件是本仓库内所有 AI 编码代理与自动化工具的强制工作约定。除非用户在具体任务中明确要求例外，否则必须严格遵守。

## 1. 项目定位与技术栈

NovelForge 是一个本地优先的个人长篇小说创作与管理工作台：

- 桌面壳：Electron + TypeScript
- 界面：React 19 + Tailwind CSS v4 + Zustand + Radix UI
- 编辑器：TipTap v3（正文以 HTML 存入数据库）
- 数据层：SQLite（better-sqlite3）+ Drizzle ORM
- 构建：Vite + 自研 `scripts/build.mjs`

主进程、预加载脚本、共享契约与渲染进程边界必须保持清晰，禁止为了省事跨层直连。

## 2. Git 提交信息格式（硬性约束）

所有提交信息必须**只有一行**，严格匹配以下格式与正则：

```text
<type>(<scope>): <subject>
```

破坏性变更允许且仅允许在 `scope` 后加一个 `!`：

```text
<type>(<scope>)!: <subject>
```

强制正则（忽略末尾换行）：

```regex
^(feat|fix|refactor|perf|test|docs|build|chore|revert)\((main|ipc|db|ui|editor|search|backup|build|deps|docs|repo)\)!?: [a-z0-9](?:[A-Za-z0-9 ,./_'-]{0,58}[A-Za-z0-9])?$
```

同时必须满足：

1. 完整首行总长度不超过 **72 个字符**。
2. 只允许列表中的 `type`：`feat`、`fix`、`refactor`、`perf`、`test`、`docs`、`build`、`chore`、`revert`。
3. 只允许列表中的 `scope`：`main`、`ipc`、`db`、`ui`、`editor`、`search`、`backup`、`build`、`deps`、`docs`、`repo`。
4. `subject` 必须使用英文，首字母小写，祈使句语气，结尾不加句号，不使用中文或表情符号。
5. 禁止 `WIP`、`update`、`fix bug`、`misc` 等无意义描述。
6. 禁止附加正文、空行、`Signed-off-by` 或 footer；需要解释背景时写在代码注释、文档或对话中。
7. 破坏性变更使用 `!`，并在 `subject` 中直接写明不兼容变化。
8. **一次 git 变更只生成 1 个 commit**：同一次任务需要提交的改动（代码、UI、文档、构建配置、依赖及 lockfile、本文件等）合并为一个提交，禁止为了按 `type`/`scope` 分类而拆成多个提交；但仍不要把本次任务之外的无关格式化、重命名或顺手清理混进来。提交信息的 `type` 与 `scope` 按本次改动的主体部分选择最贴切的一项即可。

### 类型含义

| type       | 用途                                |
| ---------- | ----------------------------------- |
| `feat`     | 新增用户可用功能                    |
| `fix`      | 修复缺陷                            |
| `refactor` | 不改变外部行为的重构                |
| `perf`     | 性能优化                            |
| `test`     | 仅修改测试、冒烟或端到端验证脚本    |
| `docs`     | 仅修改文档（含本文件）              |
| `build`    | 构建、打包、Vite、Electron 构建配置 |
| `chore`    | 仓库维护、忽略规则、依赖更新等杂务  |
| `revert`   | 回滚已有提交                        |

### 范围含义

| scope    | 适用范围                                                                                        |
| -------- | ----------------------------------------------------------------------------------------------- |
| `main`   | `src/main/index.ts`、`src/main/window.ts` 等主进程生命周期与窗口                                |
| `ipc`    | `src/shared/ipc.ts`、`src/main/ipc/**`、`src/preload/**` 契约、校验、处理器与桥接               |
| `db`     | `src/main/db/**`、`drizzle/**`、`drizzle.config.ts`、数据库仓储与迁移                           |
| `ui`     | `src/renderer/**` 下的页面、组件、状态仓库与样式（不含 `editor`、`search` 专项）                |
| `editor` | `src/renderer/src/pages/volumes/chapter-editor.tsx`、`components/revisions/**`、TipTap 相关逻辑 |
| `search` | `src/renderer/src/components/search/**` 与全局搜索交互                                          |
| `backup` | 数据备份、恢复相关仓储与 `components/data/**`                                                   |
| `build`  | `scripts/build.mjs`、`scripts/dev.mjs`、Vite/TS/ESLint/Prettier 配置                            |
| `deps`   | `package.json`、`package-lock.json` 的依赖与版本升级                                            |
| `docs`   | README、设计说明等文档文件                                                                      |
| `repo`   | `.gitignore`、`AGENTS.md`、仓库级约定与工具配置                                                 |

### 合法示例

```text
feat(editor): add autosave status indicator
fix(db): preserve chapter snapshot before restore
refactor(ui): derive modal state without effect sync
test(db): cover backup restore and cascades
docs(repo): add AGENTS.md guidelines
chore(repo): ignore local verification artifacts
chore(deps): bump electron to 45.8.3
feat(ipc)!: require novel id for search queries
```

### 非法示例

```text
update code
Fix(UI): Add loading spinner.
feat: add settings dialog
feat(ui): 添加设置弹窗
feat(ui): add settings dialog.
feat(unknown): add settings dialog
```

## 3. 进程与模块边界

1. `src/shared/ipc.ts` 是 IPC 契约的唯一来源。新增或修改通道时，必须同步更新：
   - `IpcChannel` 与 DTO/Input 类型
   - `src/main/ipc/schemas.ts` 的 Zod 校验
   - `src/main/ipc/handlers.ts` 的处理器注册
   - `src/preload/index.ts` 的 `window.api` 桥接
   - 渲染进程调用处与相关测试
2. 渲染进程禁止导入 `electron`、`node:*`、`fs`、`path`、`better-sqlite3` 或 `src/main/**`，所有系统能力必须通过 `window.api` 调用。
3. 预加载脚本只暴露业务方法，禁止暴露 `ipcRenderer`、原始通道调用、文件系统或任意 SQL 执行能力。
4. IPC handler 只负责参数校验、调用仓储与返回结果；业务规则、关联同步、事务和 SQL 必须放在 `src/main/db/repositories/**`。
5. 输入校验使用 `.strict()` 的 Zod schema；仓储层仍需负责业务校验（存在性、跨小说归属、自关联、重复关系等）。
6. 不允许关闭 `contextIsolation` 或开启 `nodeIntegration`。

## 4. 数据库与数据持久化规则

1. Schema 唯一来源是 `src/main/db/schema.ts`。修改表结构必须运行 `npm run db:generate` 生成迁移，并同时提交 `drizzle/migrations/**` 中的 SQL、snapshot 与 journal。
2. 禁止手改已生成的迁移 SQL / snapshot / journal，禁止删除历史迁移。修正迁移应追加新迁移。
3. 所有表必须带合理外键与 `ON DELETE` 行为；SQLite 连接必须保持 `PRAGMA foreign_keys = ON` 与 WAL 模式。
4. 运行时真实数据目录固定为 `%APPDATA%/NovelForge`，数据库文件为 `novelforge.db`。禁止擅自更改该路径。
5. `NF_DATA_DIR` 仅用于开发、自动化测试和隔离验证，禁止把它作为正式运行配置或写入用户文档默认路径。
6. 自动化验证禁止写入真实 `%APPDATA%/NovelForge`；数据库冒烟测试使用系统临时目录，UI 端到端测试使用 `.verify/data` 并在结束后清理。
7. 章节正文 `chapters.content` 保存 TipTap HTML；字数必须由服务端去除 HTML 标签后按非空白字符统计，并与渲染端算法保持一致。
8. 修改章节正文必须刷新所属小说的 `updatedAt`；删除章节或设定时必须清理孤立 `revisions` 与 `entity_tags`。
9. 历史版本规则不得弱化：修改设定正文或手动保存章节版本时留存快照；恢复版本前保留当前内容（内容与最新版本完全一致时可去重），且恢复内容与字数必须同步。
10. 备份必须使用一致性快照（当前为 `wal_checkpoint(TRUNCATE)` + `VACUUM INTO ?`）；恢复前必须校验 SQLite 文件头、文件名合法性并防止路径穿越；恢复后的自动重启流程必须保持可用。
11. 删除分卷不得删除章节，章节必须保留并转为未分卷。

## 5. 代码风格与语言

1. 新增代码注释、标识符、日志、测试描述和工程文档默认使用**英文**；`AGENTS.md` 使用中文。
2. 面向用户的产品界面文案保持中文，不因代码规范而翻译或改成英文。
3. 注释解释“为什么”与约束，不重复代码表面行为；禁止保留过期或误导性注释。
4. TypeScript 保持 `strict`、`noUnusedLocals`、`noUnusedParameters`、`verbatimModuleSyntax` 与 `allowImportingTsExtensions`。
5. 类型导入必须使用 `import type`；相对导入延续现有风格并显式保留 `.ts` / `.tsx` 扩展名。
6. 跨层引用使用别名 `@shared/*`（指向 `src/shared`）与 `@/*`（指向 `src/renderer/src`），避免脆弱的深层层级相对路径。
7. 禁止新增 `any`、`@ts-ignore`、`@ts-expect-error`、`eslint-disable` 来掩盖问题；确有必要时必须附上具体原因，并优先修复根因。
8. 遵循 ESLint v7 React Hooks 规则：不要在 effect 中同步 `setState`，不要在渲染期间写 ref，不要把条件表达式直接作为 `useMemo` 的依赖来源。
9. React 使用函数组件与 hooks；状态优先放入对应 Zustand store，组件只保留局部 UI 状态。
10. 复用 `src/renderer/src/components/ui/**` 与现有图标库（lucide-react）；禁止无理由引入第二套 UI 库、图标库或样式方案。
11. 仅图标的按钮必须提供 `title` 或 `aria-label`；表单控件必须有关联 `Label` 或可访问名称。
12. 用户可见错误通过 `toast` 与 `getErrorMessage` 提示；IPC 业务错误使用 `IpcError` 与明确错误码，禁止静默吞掉异常。

## 6. 构建与运行时约束

1. `vite.config.ts` 必须保留 `base: './'`；生产构建通过 `file://` 加载，改回绝对路径会导致白屏。
2. 不提交 `dist/`、`node_modules/`、`.verify/`、`*.db`、`*.db-wal`、`*.db-shm`、备份文件、日志或本机环境配置。
3. 依赖版本变化必须同时提交 `package.json` 与 `package-lock.json`（二者永不分开）；按第 2 节约定随本次变更合入同一个 commit 即可，无需单独建 `chore(deps)` 提交。
4. 不手工编辑 `dist/**`、`drizzle/migrations/**` 或 `node_modules/**` 等生成产物。
5. 除非任务明确要求，不要升级 Electron、React、TipTap、Drizzle、Vite 或 ESLint 主版本。

## 7. 测试与完成标准

每次准备提交前，至少按顺序通过：

```powershell
npm run typecheck
npm run lint
npm run test:db
npm run build
```

额外要求：

1. 修改数据库 schema、仓储、关联同步、历史版本、搜索或备份逻辑时，必须扩展或更新 `scripts/db-smoke.mjs` 并覆盖新增规则与失败分支。
2. 修改页面交互、IPC 桥接、编辑器、历史版本、全局搜索、软件设置或数据管理时，必须使用隔离数据目录运行端到端验证脚本 `scripts/e2e-verify.mjs`，并确保最终生产构建通过。
3. 端到端验证启动应用前设置隔离目录与调试端口，例如：

```powershell
$env:NF_DATA_DIR = "C:\books\novel-forge\.verify\data"
$env:NF_REMOTE_DEBUG = "9222"
npm run build
npm run start
```

4. 验收截图与日志仅保存在 `.verify/`，该目录已被忽略，禁止提交。
5. 完成标准：类型检查通过、lint 为 0 error 且不新增 warning、数据库冒烟测试全部通过、生产构建成功、相关端到端流程通过且运行期无未捕获异常或 `console.error`。
6. 不得通过删除断言、跳过检查、放宽校验或修改测试数据来让失败测试变绿。

## 8. Git 与仓库操作

1. 只有用户明确要求时才执行 `git commit`、`git push`、创建 tag、创建/删除远端仓库、修改仓库可见性或改写历史。
2. 禁止对已推送分支执行 `git push --force` 或 `--force-with-lease`，禁止 rebase/amend 已推送提交，除非用户明确要求且确认影响范围。
3. 禁止提交任何密钥、访问令牌、个人数据库、备份文件或真实用户创作内容。
4. 提交前必须检查 `git status` 与 `git diff --cached`，确认没有混入无关文件、调试脚本或敏感数据。
5. 工作区存在用户未提交改动时，不得覆盖、回退或顺手格式化这些改动；只修改任务相关文件。
6. 默认分支为 `main`；每次 git 变更只创建 1 个 commit，提交信息必须符合第 2 节的正则与全部约束。

## 9. 仓库授权与防滥用规则

1. 本仓库为 **source-available、保留所有权利（All rights reserved）** 的专有项目，授权条款以根目录 `LICENSE` 为准。禁止删除、弱化或改写版权与授权声明；禁止擅自添加 MIT、Apache-2.0、GPL 等开放许可。
2. 禁止引入无许可证、许可证不兼容或来源不明的代码、字体、图标、图片、模型与其他素材；新增依赖前必须确认其许可证允许在当前分发方式下使用。
3. GitHub 仓库所有者只有用户本人（`corokia`）。未经用户明确批准，禁止邀请/移除 collaborator、修改成员权限、添加 deploy key、PAT、GitHub App、webhook、organization secret、release、tag，禁止修改仓库名称、可见性、归档/转移/删除、默认分支、保护规则或 Actions 权限/secrets。
4. 禁止创建会执行不受信任 PR 代码或向 fork 暴露密钥的 workflow（例如 `pull_request_target` 配合 secrets、在评论事件中执行带写权限的脚本）。若用户要求新增 CI，工作流必须显式声明最小权限（默认 `permissions: contents: read`），第三方 action 必须固定到完整 commit SHA。
5. 禁止将 token、cookie、邮箱、个人路径、真实创作数据、数据库、备份、私有截图或未公开漏洞细节写入仓库、issue、PR、Actions 日志或公开回复。
6. 发现安全漏洞时不得在公开 issue 中披露利用细节；应提示使用 GitHub Security 页面的 private vulnerability reporting，并避免造成实际损害。

## 10. 冲突处理

若用户的具体指令与本文件冲突，以用户当次明确指令为准，并在最终回复中说明偏离了哪条约定；不得默默违反规则。需要长期调整约定时，先修改本文件（本文件单独调整时可用 `docs(repo)`，与其他改动同属一次变更时合并为 1 个 commit）。
