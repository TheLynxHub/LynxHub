---
name: app-localization
description: Guide and invariants for implementing, extending, and debugging localization (i18n), RTL layout behavior, translation keys, and dynamic language switching across LynxHub main process, renderer windows, child windows, modules, and extensions.
---

# App Localization Architecture & Guidelines

Use this skill when adding or updating translations, handling RTL/LTR layout transitions, adding locale files, exposing i18n APIs to plugins (modules/extensions), or debugging language switching.

## Architecture Overview

1. **Storage & State**:
   - `general_settings.language` in SQLite storage (`src/main/storageSqlite/`, schema in `src/common/types/storage.ts`).
   - Default language is `'fa'` (Persian). Supported built-ins: `'fa'`, `'en'`.
   - External packs can be placed in `localization/<langCode>/manifest.json` + `translations.json`.

2. **IPC Flow**:
   - Channels defined in `src/common/consts/ipcChannels/localization.ts`.
   - Main process manager in `src/main/managers/localization.ts` and IPC in `src/main/ipc/localization.ts`.
   - Renderer IPC client in `src/renderer/shared/ipc/localization.ts`.
   - Broadcast channel `LOCALIZATION_LANGUAGE_CHANGED` notifies all windows (main & child) to reload active translations synchronously.

3. **Renderer Layer**:
   - Central reactive store in `src/renderer/shared/localization/index.ts`:
     - `t(key, fallback?, params?)`: Main lookup function with nested dot-notation (`'settings.general.title'`) and template parameter replacement (`{name}`).
     - `getLanguage()` / `setLanguage(lang)`: State accessors.
     - `getDirection()`: Returns `'rtl'` for Persian (`'fa'`), `'ltr'` for English (`'en'`).
     - `useTranslation()`: React hook subscribing to language changes to force re-renders.
     - Document layout handling: `updateDocumentDirection(lang)` sets `document.documentElement.dir` (`rtl` | `ltr`) and `document.documentElement.lang`.

4. **Child Windows**:
   - Independent renderer entries (`src/renderer/childWindows/**`) must call `initializeLocalization()` upon startup and listen for language changes so dialogs and context menus match the application locale.

5. **Plugins (Modules & Extensions)**:
   - **Extensions**: `loader.ts` exposes `i18n: { t, getLanguage, getDirection, useTranslation }` on `ExtensionRendererApi`. Extensions can translate UI components seamlessly.
   - **Modules**: Module cards receive card titles and descriptions via translation keys or localized structures, falling back gracefully if unlocalized.

## Key Rules & Invariants

- **Always include English (`en`) and Persian (`fa`)** when adding any new translation key in `src/renderer/shared/locales/`.
- **RTL vs LTR Styling**: Avoid hardcoded physical left/right paddings/margins where directional flipping is required; prefer logical classes or directional checks when necessary.
- **Font Rendering**: Persian uses Nunito / Vazirmatn / system fallbacks; monospace must always preserve `font-JetBrainsMono`.
- **Validation**: After modifying localization files, always run `npm run validate` (or `npm run validate:web`).
