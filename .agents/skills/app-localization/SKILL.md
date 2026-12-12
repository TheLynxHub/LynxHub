---
name: app-localization
description: Implement, extend, and debug localization (i18n), RTL/LTR layout behavior, translation keys, companion fonts, and dynamic language switching across LynxHub main process, main window, child windows, modules, and extensions. Use when adding user-facing text, updating `localization/**` or `src/renderer/shared/locales/**`, changing `scripts/localization.js`, or fixing RTL/font issues.
---

# App Localization (i18n & RTL)

## Architecture Overview

1. **Default & Built-In Packs**:
   - Default language is `'en'` (`DEFAULT_DATA.app.language` in `src/main/storage/index.ts`).
   - 36+ built-in language packs live under `localization/<lang>/{manifest.json,translations.json}`, re-exported via `src/renderer/shared/locales/<lang>.ts` and `src/renderer/shared/locales/index.ts` (`BUILTIN_LANGUAGES`, `BUILTIN_TRANSLATIONS`), and also imported in `src/main/managers/localization.ts` (`BUILT_IN_LANGUAGES`).
   - Runtime priority (`LocalizationManager` in `src/main/managers/localization.ts`): user-installed packs in `<AppData>/Localizations/` > workspace `localization/` (in dev) > built-in packs.
2. **Renderer Core (`src/renderer/shared/localization/index.ts`)**:
   - `initLocalization(initialLocale?, initialCustomFont?)`: activates built-in dict synchronously, sets `<html lang dir>` and `--font-sans-stack` via `applyLanguageToDOM`, registers `localizationIpc.onChanged` multi-window sync, and fetches external packs from main process.
   - `t(key, arg1?, arg2?)`: supports both `t(key, 'Fallback', {count})` and `t(key, {count}, 'Fallback')`. Lookup chain: active dict -> English dict -> fallback arg -> `key`.
   - `useTranslation()`: React hook (`useSyncExternalStore`) returning `{t, locale, direction, isRTL, manifest, availableLanguages, customFont, setLocale}`.
   - `i18n`: imperative singleton (`{t, setLocale, getLocale, getDirection, isRTL, getManifest, getAvailableLanguages}`), also attached to `window.__LYNX_I18N__`.
3. **IPC & Multi-Window Sync**:
   - Channels: `src/common/consts/ipcChannels/localization.ts`.
   - Main: `src/main/ipc/localization.ts` + `LocalizationManager.broadcastLanguageChange(locale, customFont)` pushes `localization:changed` to `mainWindow`, `childWindowManager` (`contextMenu.html`), `quickWindowManager`, and `toastWindow`.
   - Child windows (`childWindows/contextMenu/index.tsx`, `childWindows/quickWeb/index.tsx`) must call `storageIpc.get('app').then(app => initLocalization(app?.language, app?.customFont))` on boot.
4. **Plugins**:
   - Extensions receive `i18n` on `ExtensionRendererApi`.
   - Card titles/descriptions resolve localized keys (`modules.<id>.description` etc.) with fallback to card metadata.

## Playbooks

### Add a New User-Facing String
1. Use `const {t} = useTranslation();` (or `i18n.t` outside React) with a clear dot-nested key: `t('settings.general.myOption', 'My Option')`.
2. Add the key + value to:
   - `localization/template/translations.json`
   - `localization/en/translations.json`
   - `localization/fa/translations.json` (and any other updated packs)
3. Check or fill remaining language packs with `scripts/localization.js`:
   ```bash
   npm run i18n:check          # Audit missing keys across all 36+ languages
   npm run i18n:fill           # Optional: populate missing keys with English fallback
   ```

### Add a New Built-In Language
1. Scaffold files: `npm run i18n:create -- <langCode>` (creates `localization/<code>/{manifest.json,translations.json}` and `src/renderer/shared/locales/<code>.ts`).
2. Import and register the manifest & translations in BOTH:
   - `src/renderer/shared/locales/index.ts` (`BUILTIN_LANGUAGES`, `BUILTIN_TRANSLATIONS`)
   - `src/main/managers/localization.ts` (`BUILT_IN_LANGUAGES`)
3. Translate `localization/<code>/translations.json` (or run `npm run i18n:missing` -> translate -> `npm run i18n:apply -- localization/missing/<code>.txt`).

## RTL & Font Invariants

- Wrap root `<App />` and portal/toast trees with React Aria `<I18nProvider locale={locale}>` and pass `dir={direction}` to `<ListBox>` / directional menus where needed.
- Always use logical Tailwind classes (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`) instead of physical `ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*` on directional UI.
- Companion fonts (`Vazirmatn`, `Rubik`, `Prompt`, `Baloo 2`, `MPLUSRounded1c`, `NotoSansKR`, `NotoSansSC`, `NotoSansTC`) are configured in `src/renderer/shared/assets/fonts/fonts.css`. Keep monospace text on `font-JetBrainsMono`.

## Validate

```bash
npm run i18n:check
npm run validate:web    # or npm run validate if main localization.ts changed
```
