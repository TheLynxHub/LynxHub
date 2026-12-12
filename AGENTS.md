# LynxHub Agent Guide

LynxHub is a cross-platform Electron desktop workstation (`electron-vite`, React 19, TypeScript, HeroUI v3, Tailwind CSS v4, Redux Toolkit, Zustand, SQLite + Drizzle ORM) for installing, configuring, and running local AI interfaces with an embedded terminal and browser.

## Repository Map

| Path | Purpose | Guide |
| --- | --- | --- |
| `src/main/` | Electron main process, managers, SQLite storage, plugins, IPC servers | [src/main/README.md](src/main/README.md) |
| `src/renderer/` | Main window, unified child overlay (`contextMenu.html`), `quickWeb`, `loading`, `toast` | [src/renderer/README.md](src/renderer/README.md) |
| `src/common/` | Cross-process IPC channel constants, shared types, pure utilities | [src/common/README.md](src/common/README.md) |
| `src/preload/` | Preload bridges (`index.js` for app windows, `webview.js` for browser dialogs) | — |
| `localization/` | 36+ built-in language packs (`manifest.json` + `translations.json`) + `template/` | [localization/README.md](localization/README.md) |
| `scripts/` | Dev helpers: `localization.js` (i18n CLI) and `switchPlugin.ts` (clone dev plugin) | — |
| `module/` *(gitignored)* | Optional local dev module repo (`@lynx_module/*`); app runs cleanly without it | — |
| `extension/` *(gitignored)* | Optional local dev extension repo (`@lynx_extension/*`); app runs cleanly without it | — |

## Essential Commands

```bash
# Development (Windows runs electron-vite dev; Linux/macOS adds --noSandbox)
npm run dev

# Validation (ALWAYS run the matching check after edits — never set timers)
npm run validate:web      # src/renderer/** changed (prettier + eslint + tsc)
npm run validate:node     # src/main/** changed
npm run validate:ext      # extension/** changed
npm run validate:module   # module/** changed
npm run validate          # src/common/**, root configs, or cross-process changes

# Localization CLI (scripts/localization.js)
npm run i18n:check        # Audit missing translation keys across all languages
npm run i18n:missing      # Export missing keys to localization/missing/
npm run i18n:fill         # Fill missing keys with English fallback
npm run i18n:create -- nl # Scaffold manifest.json, translations.json, locales/nl.ts

# Dev plugin switcher
npx tsx scripts/switchPlugin.ts --list
npx tsx scripts/switchPlugin.ts --extension -i 1   # or --module
```

## Skill Routing (Read Before Editing a Subsystem)

Project skills live in `.agents/skills/<name>/SKILL.md` and rules in [.agents/rules/rules.md](.agents/rules/rules.md):

| If your task touches... | Load this skill first |
| --- | --- |
| `.tsx` components, HeroUI v3, Tailwind v4 tokens, modals, toasts, icons, Settings UI/search | `lynxhub-ui` + `heroui-react` |
| Tabs, `TabModal`/`TabAlertDialog`, `AppPages`, child windows, Redux slices/hooks, cards, session restore | `lynxhub-core-architecture` |
| Terminal (`node-pty`, xterm addons, shell integration), Browser (`WebContentsView`), Bookmarks, `QuickWeb` | `terminal-and-browser` |
| Adding, changing, or debugging IPC channels (`common` / `main` / `renderer`) | `electron-ipc` |
| SQLite tables, Drizzle schema, `DEFAULT_DATA`, migrations, encrypted browser data | `storage-app-usage` |
| Modules, extensions, `StaticsManager` 7z/2-version rotation, `InstallStepper`, plugin APIs | `plugin-system` |
| Translation keys, `localization/`, `locales/`, RTL layout, companion fonts | `app-localization` |
| Live Electron debugging via CDP (`9333`), `agent-browser`, process metrics, `--unload-plugins` | `electron-debugging` |

## Documentation Maintenance

When you modify architecture, add features/APIs/scripts, or uncover new codebase gotchas while working, always update the affected `README.md` guides, `AGENTS.md`, `.agents/rules/rules.md`, and `.agents/skills/*` (or add a new skill if warranted) so project docs never drift.
