---
trigger: always_on
---

# LynxHub Desktop Agent Rules

## Project Context

- **Name**: LynxHub Desktop Client (`lynxhub`).
- **Environment**: Electron app built with `electron-vite`.
- **UI Framework**: Always use **HeroUI v3** (`@heroui/react`) for UI components.
  - **Styling Rules**: Never alter or override default HeroUI component styling (such as changing border-radius with `rounded-*`, custom backgrounds, or other default visual design properties) except when a special, custom design/implementation is explicitly needed. Always respect and adhere to the latest HeroUI docs provided via the agent plugin.
  - **CRITICAL**: The project uses HeroUI v3, which is completely rewritten and different from HeroUI v2. All internal/pre-existing knowledge the agent has about HeroUI is outdated/wrong.
  - **CRITICAL**: When modifying or adding anything to `.tsx` files, the agent MUST unconditionally use the `heroui-react` skill to fetch the latest HeroUI v3 documentation. This is non-negotiable.
  - **Prohibited HeroUI v2 Tokens & Utilities**:
    - **Font Sizes**: NEVER use `text-tiny`, `text-small`, `text-medium`, `text-large`. Use standard Tailwind classes (`text-xs`, `text-sm`, `text-base`, `text-lg`).
    - **Border Radius & Width**: NEVER use `rounded-small`, `rounded-medium`, `rounded-large`, `border-small`, `border-medium`, `border-large`. Use standard Tailwind classes (`rounded-sm`, `rounded-md`, `rounded-lg`, `border`, `border-2`, `border-[3px]`).
    - **Color Token Renames**: `primary` is replaced by `accent` (`bg-accent`, `text-accent`, `border-accent`, `bg-accent-soft`). `secondary` color token is removed (use `default`, `accent`, `muted`, or custom theme colors like `LynxPurple`). `content1-4` are removed (use `surface`, `surface-secondary`, `surface-tertiary`, `surface-quaternary`, or `overlay`).
    - **No Numbered Color Scales**: Numbered shades (`default-500`, `warning-600`, `danger-700`, `foreground-400`, `primary-50`, etc.) do NOT exist in HeroUI v3. Use semantic variants (`-soft`, `-hover`), base tokens (`accent`, `danger`, `warning`, `success`), `muted`, `text-foreground`, or standard opacity modifiers (`text-foreground/80`, etc.).
    - **Transitions**: NEVER use custom transition classes like `transition-background` or `transition-colors-opacity`. Use standard Tailwind transition utilities (`transition-colors`, `transition-opacity`, `transition-all`, etc.).
- **Main Process**: Located under `src/main/`. Node.js and Electron APIs.
- **Renderer Process**: Located under `src/renderer/`. React-based UI.
- **Styling**: Tailwind CSS v4.

## MCP Tools & Skills Guidelines

Always leverage the available MCP tools and skills corresponding to the task at hand to ensure optimal code design, compliance with project constraints, and speed of implementation. Refer to specific project skills located in the `.agents/skills` folder:

- **electron-debugging**: Inspect, automate, test, and debug the running LynxHub Electron app via Chrome DevTools Protocol (CDP port 9333) using agent-browser or direct CDP WebSocket.
- **electron-ipc**: Implement and maintain IPC flows in LynxHub Electron across shared channel constants, main-process handlers, and renderer APIs.
- **icon-usage**: Guidelines and searchable lists for selecting icons from `@solar-icons/react` (v2 primary choice), `lucide-react` (fallback), and `@icons-pack/react-simple-icons` (brand logos).
- **lynxhub-core-architecture**: Safely modify LynxHub core runtime architecture across tabs, tab-scoped modals, session topbar, terminal/browser integration, child windows (including context menu), Redux state flow, cards, and plugin loading.
- **plugin-system**: Work safely on LynxHub plugin architecture (modules and extensions), including loader behavior, validation rules, lifecycle callbacks, and API surface changes.
- **storage-app-usage**: Implement and maintain LynxHub persistent storage and how that data is consumed in the app, including schema updates, default values, migrations, encrypted browser history handling, storage IPC channels/handlers/wrappers, and renderer storage initialization.
- **app-localization**: Guide and invariants for implementing, extending, and debugging localization (i18n), RTL layout behavior, translation keys, and dynamic language switching across LynxHub main process, renderer windows, child windows, modules, and extensions.

## Workflow & Development Rules

- **Post-Change Verification**: After making changes, you MUST run validation commands to verify correctness:
  - If changes are under the **renderer process** only (`src/renderer/`), run `npm run validate:web` (runs linter:web and typecheck:web).
  - If changes are under the **main process** only (`src/main/` or Node files), run `npm run validate:node` (runs linter:node and typecheck:node).
  - If changes are under **extensions** (`extension/`), run `npm run validate:ext` (runs fix-linter-ext and typecheck).
  - If changes are under **modules** (`module/`), run `npm run validate:module` (runs fix-linter-module and typecheck).
  - If changes affect **both** main and renderer (or other global configurations like root configs, typescript settings), run `npm run validate` (runs full validation).
- **No Timers for Validation**: NEVER use or set a timer (e.g. via the `schedule` tool) for any validation scripts (`npm run validate*`). Run the validation commands directly and wait for them to finish naturally.
- **Localization (i18n) Rules**:
  - Whenever introducing user-facing text in the main app or child windows, NEVER hardcode plain strings. Use `t('nested.key', 'Default Text')` from `@lynx_shared/localization`.
  - Always add both English (`src/renderer/shared/locales/en.ts`) and Persian (`src/renderer/shared/locales/fa.ts`) translations, and update `localization/template/translations.json`.
  - Preserve RTL layout compatibility (`dir="rtl"` vs `dir="ltr"`).
- **Main Process Restart Rule**: When files in the main process (`src/main/` or Node files, SQLite storage, IPC definitions, etc.) change, Electron requires a full application restart. Ask the user to restart the app before starting tests. If changes are only in the renderer (`src/renderer/`), a window reload via CDP or Vite HMR is sufficient.

## Code Style & Formatting Guidelines

Strictly follow the project's ESLint and Prettier configuration:

- **Single Quotes**: Use single quotes for strings (`'example'`).
- **Print Width / Max Line Length**: 120 characters. If JSX tags are deeply nested, extract them to local variables or helper methods to avoid indentation pushing lines past the 120-character limit.
- **Bracket Spacing**: Do NOT put spaces inside object brackets (`bracketSpacing: false`, e.g., `{version: '19'}`).
- **Bracket Same Line**: HTML/JSX closing brackets should be on the same line as the last attribute (`bracketSameLine: true`).
- **Arrow Parentheses**: Avoid parentheses around a single arrow function parameter when possible (`arrowParens: 'avoid'`, e.g., `x => x * 2`).
- **End of Line**: Auto (`endOfLine: 'auto'`).
- **React Imports**: Avoid default `import React` imports when possible (React 17+ doesn't require it for JSX). Instead, use explicit named imports/destructuring from `'react'` (e.g. `import {useState, useEffect} from 'react'`).
- **No Wildcard Imports**: NEVER use wildcard imports (`import * as ...`) for icon libraries or larger utility/component packages. Always import specific modules/components directly using explicit named imports `{}` to optimize build sizes and compile speeds.

## Icons & Utilities Guidelines

- **Icons**: Always prioritize using `@solar-icons/react` (v2) first. If no suitable icon is found, fall back to `lucide-react`. For brand logos, use `@icons-pack/react-simple-icons`.
  - **Styles & Import Path**: NEVER import directly from the main index (`@solar-icons/react`). Always import from a specific style subpath in kebab-case (e.g. `@solar-icons/react/bold-duotone` or `@solar-icons/react/linear`) to optimize bundle size and compile speed.
  - **Component Naming**: In `@solar-icons/react` v2, component names **ALWAYS end with the `Icon` suffix** (e.g. `MagnifierIcon`, `SettingsIcon`, `SunIcon`, `HamburgerMenuIcon`).
  - **Style Selection**: Prioritize **bold-duotone** (`@solar-icons/react/bold-duotone`) style icons for rich visual design. If an icon is naturally line-only (such as a hamburger menu, magnifier search icon, or close button), use **linear**, **outline**, or **line-duotone** styles.
- **Utility Functions**: Use `lodash-es` where applicable to keep code clean and optimized. If a custom, self-implemented helper is more optimal or tailored, write a custom implementation instead.

## Typography Guidelines

- **Main Font**: Nunito is the main font and is applied globally in CSS to all elements, so you do not need to specify it.
- **Monospace Font**: Always use `font-JetBrainsMono` for monospace text layout/styling.

## Rule Maintenance & Self-Updating

- **Update Rules Constantly**: Whenever you discover a new project constraint, pattern, setup caveat, library detail, or codebase design pattern, you must update this rules file immediately.
- **Learn from User Instructions**: If the user explicitly instructs you to "always do", "never do", or consistently avoid/prefer certain practices, analyze if this is a general project-wide preference that needs to be remembered for future conversations. If so, update this rules file to record that instruction.
- **Document Codebase/Workflow Changes**: If you modify the codebase architecture, introduce new libraries, change configurations, or alter workflows, update these rules to reflect those changes for future reference.
