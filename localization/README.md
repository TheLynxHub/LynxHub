# LynxHub Localization System

LynxHub ships with 36+ built-in language packs and supports community/custom language packs loaded at runtime from `%APPDATA%/LynxHub/Localizations/` (or `<exe>/LynxHub_Data/Localizations/` in portable mode).

## Directory Structure

```text
localization/
├── template/           # Master template (manifest.json + translations.json)
├── en/                 # Default language (English)
├── fa/                 # Persian (RTL, Vazirmatn)
├── ar/, de/, es/, fr/, ja/, ko/, zh-Hans/, zh-Hant/, ...
└── README.md
```

Each language pack contains:
- `manifest.json`: metadata, layout direction (`ltr` | `rtl`), and optional font stack.
- `translations.json`: nested JSON key-value map (`{varName}` placeholders preserved).

## `manifest.json` Spec

```json
{
  "id": "fa",
  "name": "Persian",
  "nativeName": "فارسی",
  "direction": "rtl",
  "author": "LynxHub Community",
  "version": "1.0.0",
  "font": {
    "family": "Vazirmatn",
    "sansStack": "Vazirmatn, Nunito, system-ui, sans-serif"
  }
}
```

| Field | Required | Notes |
| --- | --- | --- |
| `id` | Yes | BCP 47 code (`en`, `fa`, `es-419`, `zh-Hans`, `pt-BR`, etc.) |
| `name` | Yes | Language name in English |
| `nativeName` | Yes | Language name in native script |
| `direction` | Yes | `'ltr'` or `'rtl'` |
| `author`, `version` | No | Optional pack metadata |
| `font.family`, `font.sansStack`, `font.customFontUrl` | No | Overrides `--font-sans-stack` on `document.documentElement` |

Companion fonts bundled in `src/renderer/shared/assets/fonts/fonts.css`: `Nunito` (Latin/Cyrillic/Greek default), `Vazirmatn` (Persian/Arabic/Urdu), `Rubik` (Hebrew), `Prompt` (Thai), `Baloo 2` (Hindi/Bengali), `MPLUSRounded1c` (Japanese), `NotoSansKR` (Korean), `NotoSansSC` / `NotoSansTC` (Chinese).

## Maintainer & Developer CLI (`scripts/localization.js`)

```bash
npm run i18n:check                # Audit missing keys across all language folders
npm run i18n:missing              # Generate localization/missing/{all_missing.txt,<lang>.txt,json/<lang>.json}
npm run i18n:fill                 # Fill missing keys with English fallback text
npm run i18n:apply -- <path>      # Merge a translated .txt or .json file back into translations.json
npm run i18n:create -- <codes>    # Scaffold localization/<code>/* and src/renderer/shared/locales/<code>.ts
```

Note for developers adding a **built-in** language: after `npm run i18n:create -- <code>`, register the new pack in both `src/renderer/shared/locales/index.ts` and `BUILT_IN_LANGUAGES` in `src/main/managers/localization.ts`.

## Testing Custom Language Packs in LynxHub

1. Run LynxHub (`npm run dev`).
2. Open **Settings → General → Language & Font**.
3. Click **Open Localizations Folder** or **Import Language Pack** (supports a folder, `.json`, `.zip`, `.7z`, `.tar.gz`), then pick the language from the dropdown to verify layout direction (`RTL`/`LTR`) and font rendering live.
