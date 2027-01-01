# NovelForge

NovelForge is a local-first desktop workspace for planning and writing long-form fiction. It keeps worldbuilding, characters, relationships, story events, volumes, chapters, revision history, and settings in a single local SQLite database.

The application interface is currently in Chinese.

## Features

- **Library**: create, edit, open, and delete novels.
- **Overview**: word count, chapter, character, setting, event, and relationship statistics with quick-create actions.
- **World settings**: category filters, full-text keyword search, tags, character links, and automatic revision snapshots.
- **Characters**: structured profiles with aliases, state, faction, appearance, background, abilities, possessions, notes, tags, and linked settings/events.
- **Relationships**: directed relationship records with validation against self-links and duplicates.
- **Story events**: ordered timeline with linked characters, settings, and chapters.
- **Volumes and chapters**: volume/chapter management, moving and reordering, unassigned chapter grouping.
- **Writing editor**: TipTap-based rich-text editor with bold/italic/strike, headings, lists, quotes, dividers, undo/redo, debounced autosave, save-on-blur/switch, and recoverable revision history.
- **Global search**: `Ctrl/Cmd + K` search across settings, characters, events, chapter text, and relationships.
- **Data management**: consistent local backups, backup list/delete, restore-and-restart flow.
- **Preferences**: serif/sans editor font, 12-28px font size, autosave delay, live preview.

## Tech stack

- Electron + TypeScript
- React 19 + Tailwind CSS v4 + Zustand + Radix UI
- TipTap v3
- SQLite (better-sqlite3) + Drizzle ORM
- Vite

## Getting started

Requirements: Node.js 22 or newer.

```powershell
npm install
npm run dev
```

Production build and launch:

```powershell
npm run build
npm run start
```

## Verification

```powershell
npm run typecheck
npm run lint
npm run test:db
npm run build
```

The repository also contains an isolated CDP end-to-end verification harness in `scripts/e2e-verify.mjs`. It must only be run against a disposable data directory via `NF_DATA_DIR`; never point automated tests at real user data.

## Local data and privacy

- Database: `%APPDATA%\NovelForge\novelforge.db` on Windows.
- Backups: `%APPDATA%\NovelForge\backups\`.
- `NF_DATA_DIR` overrides the data directory for development and automated verification only.
- NovelForge is local-first. It does not include telemetry, analytics, cloud sync, or external AI services.
- Do not commit databases, backups, screenshots of personal writing, credentials, or local environment files.

## Security

Please do not disclose security vulnerabilities in public issues. Use the repository's **Security** tab and GitHub private vulnerability reporting so the maintainer can assess and fix the issue privately.

## Contributions

This repository is not open to unsolicited external contributions. Do not submit pull requests containing code, assets, or documentation unless the maintainer invited them in advance.

## License and acceptable use

Copyright (c) 2027 corokia. All rights reserved.

This project is **source-available and proprietary**, not open source. Viewing the repository does not grant any right to copy, modify, distribute, publish, sublicense, sell, deploy, or create derivative works from the code or assets. See [LICENSE](LICENSE) for the full terms. For any permission request, contact the repository owner through GitHub.

The software is provided "as is", without warranty of any kind. Use it at your own risk and back up your writing data regularly.
