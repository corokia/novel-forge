# NovelForge

本地优先的个人长篇小说创作工作台（Electron + React + SQLite + TipTap），界面为中文。书稿、设定、人物与历史版本都保存在本机，不联网上传，也不依赖外部 AI 服务。

## 功能

- **书库与创作概览**：多部小说管理，自动汇总字数、卷章与设定数量。
- **世界设定与人物档案**：分类、标签、互相关联与设定历史快照；人物支持状态筛选、外貌性格、经历与能力记录。
- **人物关系与剧情事件**：有向人物关系记录、剧情时间线，支持关联人物、设定与章节。
- **卷章与写作编辑器**：分卷章节管理、TipTap 富文本、稿纸排版、首行缩进、专注模式、自动保存与历史版本恢复。
- **全局搜索与备份恢复**：`Ctrl + K`（macOS 为 `Cmd + K`）跨栏目检索直达；支持完整备份、回滚与恢复后自动重启。

## 下载、升级与数据位置

从 GitHub Releases 下载安装包（当前未做代码签名）：

- **Windows x64**：`NovelForge-<版本>-win-x64.exe`（安装版）或 `.zip`（免安装版）。若出现 SmartScreen 提示，点「更多信息 → 仍要运行」。
- **macOS**：M 系列芯片选 `mac-arm64`，Intel 选 `mac-x64` 的 `.dmg` 或 `.zip`。首次启动右键应用选择「打开」。

**升级**：在应用「软件设置 → 关于与更新」点「打开发布页检查更新」下载新版——Windows 直接运行新版 `.exe` 覆盖安装（自动沿用原安装目录），macOS 将新版 `NovelForge.app` 拖入「应用程序」替换旧版。书稿数据在覆盖升级和默认卸载时都不会被删除；升级前建议先在「数据管理」做一次完整备份。

数据库与同目录下的 `backups/` 备份目录位置：

- **Windows**：`%APPDATA%\NovelForge\`
- **macOS**：`~/Library/Application Support/NovelForge/`

## 本地开发与打包

环境要求 Node.js ≥ 22（Windows 10/11 或 macOS 13+）。注意 `npm run dev` 默认读写真实数据目录，调试前请先备份或临时设置 `NF_DATA_DIR` 指向隔离测试目录。

```bash
npm install
npm run dev                    # 开发模式（渲染层热更新）
npm run build && npm start     # 生产构建并运行
npm run test:db                # 数据库冒烟测试

# 打包当前平台，产物输出在 release/
npm run package -- --win --x64     # Windows x64（.exe 与 .zip）
npm run package -- --mac --arm64   # macOS Apple Silicon（.dmg 与 .zip）
npm run package -- --mac --x64     # macOS Intel（.dmg 与 .zip）
```

Electron 首次下载较慢可临时设置镜像环境变量 `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/`。向远端推送严格格式的正式标签 `vX.Y.Z`（如 `v0.1.1`，不支持预发布或前导零）会自动触发 GitHub Actions 打包 Win/mac 三平台并发布到 Releases。其余开发约定见 [AGENTS.md](AGENTS.md)。

## 许可与安全

请勿在公开 Issue 中披露漏洞细节，请通过 GitHub 仓库的 **Security → Private vulnerability reporting** 提交私密报告。

Copyright (c) 2027 corokia. All rights reserved.

本仓库采用**专有的源码可见许可（Proprietary source-available license）**，**不是开源软件**。自然人在个人、非商业目的下，可以下载源码、本地构建、在自己的设备上使用，并用于创作、管理、保存或编辑个人作品；不得用于商业目的、公开托管或向第三方提供服务，也不得修改、发布、分发、再许可、出售、出租或重新打包。除个人许可与 GitHub 平台正常浏览外，未经版权持有人事先明确书面许可，不得将本项目用于其他商业或非商业产品/项目，或用于训练、微调、评估机器学习模型。

完整条款以仓库中的 [LICENSE](LICENSE) 文件为准；任何许可申请请通过 GitHub 联系仓库所有者 `corokia`。

软件按“原样”（AS IS）提供，不附带任何形式的明示或默示担保。请在日常写作中定期使用内置的数据备份功能保护自己的作品。
