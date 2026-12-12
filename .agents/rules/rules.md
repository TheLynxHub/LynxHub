---
trigger: always_on
---

# LynxHub Desktop Rules

## 1. Research & Tooling First

- **CodeGraph First**: Because `.codegraph/` exists at repo root, call `codegraph_explore` (`projectPath` + `query`) BEFORE using grep, file search, or reading source files. Treat returned source as already read.
- **HeroUI v3 Docs Mandatory**: Before adding or editing any `.tsx` file, ALWAYS activate the `heroui-react` skill (or `heroui-react` MCP) to check v3 APIs. Never rely on HeroUI v2 memory.
- **Icons MCP First**: For icons, call `solar-icons` MCP (`solar_search_icons`, `solar_get_icon`) first with `framework: "react"` and `style: "bold-duotone"` (or `linear`/`outline` for line-only icons). Fall back to `lucide-react`, and use `@icons-pack/react-simple-icons` for brand logos.
- **Read Subsystem Skills**: Before editing core areas, load the matching skill in `.agents/skills/`: `lynxhub-ui`, `lynxhub-core-architecture`, `terminal-and-browser`, `electron-ipc`, `storage-app-usage`, `plugin-system`, `app-localization`, `electron-debugging`.

## 2. HeroUI v3 & UI Guardrails

- **Do Not Override Default Styling**: Keep HeroUI v3 default component styling (`rounded-*`, default backgrounds, etc.) intact unless a custom layout explicitly requires it.
- **Prohibited HeroUI v2 Tokens** (do NOT exist in v3):
  - Font sizes: NEVER use `text-tiny`, `text-small`, `text-medium`, `text-large` — use `text-xs`, `text-sm`, `text-base`, `text-lg`.
  - Radii & borders: NEVER use `rounded-small`, `rounded-medium`, `rounded-large`, `border-small`, `border-medium`, `border-large` — use standard Tailwind (`rounded-sm`, `rounded-md`, `rounded-lg`, `border`, `border-2`).
  - Colors: `primary` -> `accent` (`bg-accent`, `text-accent`, `border-accent`, `bg-accent-soft`); `secondary` token removed -> use `default`, `accent`, `muted`, or `LynxPurple`; `content1-4` removed -> use `surface`, `surface-secondary`, `surface-tertiary`, `surface-quaternary`, `overlay`.
  - Numbered color scales (`default-500`, `warning-600`, `danger-700`, `foreground-400`, `primary-50`) do NOT exist — use semantic tokens (`accent`, `danger`, `warning`, `success`, `muted`, `semi-muted`) or opacity modifiers (`text-foreground/80`).
  - Transitions: NEVER use `transition-background` or `transition-colors-opacity` — use `transition-colors`, `transition-opacity`, `transition-all`.
- **Tab-Scoped Modals**: Use `<TabModal>` or `<TabAlertDialog>` (never raw un-scoped `Modal` inside tab content).
- **Fonts**: `Nunito` (and script companions) are set globally on `html`/`body` via `--font-sans-stack`. Use `font-JetBrainsMono` for monospace text.
- **Settings Search**: When adding or changing settings UI, update `BUILTIN_SECTION_SEARCH_TEXTS` in `src/renderer/mainWindow/pages/settings/SettingsSearchRegistry.ts` and wrap items in `<SettingsFilterItem>`.

## 3. Icons & Utilities

- **Never Import Solar Root**: NEVER import from `@solar-icons/react`. Always import from a kebab-case style subpath (`@solar-icons/react/bold-duotone` or `@solar-icons/react/linear`, etc.) or specific icon subpath.
- **Icon Suffix**: `@solar-icons/react` v2 components end with `Icon` (`MagnifierIcon`, `SettingsIcon`, `SunIcon`).
- **No Wildcard Imports**: Never use `import * as ...` for icons or large utility packages; use explicit named imports `{...}`. Use `lodash-es` where helpful.

## 4. Localization (i18n) & RTL

- **Never Hardcode User-Facing Text**: Use `t('nested.key', 'Default English Text')` from `@lynx_shared/localization`.
- **Sync Translation JSONs**: Update `localization/template/translations.json`, `localization/en/translations.json`, and `localization/fa/translations.json` (plus run `npm run i18n:check` / `npm run i18n:fill`).
- **RTL Safe**: Support both `dir="rtl"` and `dir="ltr"` using logical Tailwind properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`).

## 5. Code Style (Enforced by ESLint & Prettier)

- **Formatting**: `singleQuote: true`, `printWidth: 120`, `bracketSpacing: false` (`{a: 1}`), `bracketSameLine: true`, `arrowParens: 'avoid'`, `endOfLine: 'auto'`.
- **React Imports**: No default `import React` — use named imports (`import {useState} from 'react'`).
- **Sorted Imports & JSX Props**: `simple-import-sort` enforces sorted imports/exports; `perfectionist/sort-jsx-props` sorts JSX props ascending by line length (`multiline-prop` -> `unknown` -> `shorthand-prop`); `jsx-a11y/alt-text` errors on missing `alt`.

## 6. Verification & Restart Workflow

- **Always Validate After Edits** (run directly and wait — NEVER set timers via `schedule`):
  - Renderer only (`src/renderer/`): `npm run validate:web`
  - Main only (`src/main/`): `npm run validate:node`
  - Extension (`extension/`): `npm run validate:ext`
  - Module (`module/`): `npm run validate:module`
  - Shared (`src/common/`), both processes, or root configs: `npm run validate`
- **Restart vs Reload**: Main-process changes (`src/main/**`, `src/preload/**`, storage/IPC) require asking the user to restart Electron before live testing. Renderer-only changes (`src/renderer/**`) apply via Vite HMR or CDP reload (`--cdp 9333`).

## 7. Keep Docs, Rules & Skills Current

- **Update After Changes or Discoveries**: Whenever you add features, change architecture/workflows/APIs/shortcuts, or discover new constraints or gotchas while working, update the matching `README.md` files (`README.md`, `src/*/README.md`, `localization/README.md`), `AGENTS.md`, `.agents/rules/rules.md`, and `.agents/skills/*` (or add a new skill if a subsystem needs one) before finishing.
- **Record User Preferences**: When the user sets a recurring preference ("always do", "never do"), capture it in `.agents/rules/rules.md` (and `AGENTS.md` if project-wide).
