# LynxHub Localization System

Welcome to the **LynxHub Localization System**. LynxHub is designed to be fully modular and community-driven, allowing anyone to translate the entire app, customize fonts, and publish language packages.

---

## 📁 Language Package Structure

Each language package resides in its own folder (e.g. `localization/fa` or `localization/es`) or can be distributed as a standalone `.json` package.

A complete language package consists of:

```
my-language/
├── manifest.json       # Metadata, direction (LTR/RTL), and custom font configuration
└── translations.json   # Full translation key-value mappings
```

---

## ⚙️ `manifest.json` Specification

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

### Manifest Fields:

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `id` | `string` | **Yes** | Standard BCP 47 language code (e.g. `en`, `fa`, `zh-CN`, `es`, `de`). |
| `name` | `string` | **Yes** | Language name in English (e.g. `Persian`, `Spanish`). |
| `nativeName` | `string` | **Yes** | Language name in its native script (e.g. `فارسی`, `Español`). |
| `direction` | `'ltr' \| 'rtl'` | **Yes** | Layout direction. Set to `rtl` for Persian, Arabic, Hebrew, Urdu, etc. |
| `author` | `string` | No | Translator name, handle, or organization. |
| `version` | `string` | No | Semantic version of this language pack (e.g. `1.0.0`). |
| `font` | `object` | No | Custom font settings. |
| `font.family` | `string` | No | Name of the primary UI font (e.g. `Vazirmatn`, `Rubik`, `Baloo 2`). |
| `font.sansStack` | `string` | No | Complete CSS font-family stack. LynxHub applies this to `--font-sans-stack`. |
| `font.customFontUrl` | `string` | No | Relative path or URL to a `.ttf` / `.woff2` font file included in the package. |

---

## 🔤 Custom Fonts

LynxHub includes high-quality bundled companion fonts:
- **English / Latin / Cyrillic**: `Nunito`
- **Persian / Arabic**: `Vazirmatn`
- **Hebrew**: `Rubik`
- **Thai**: `Prompt`
- **Hindi / Devanagari**: `Baloo 2`
- **Japanese**: `MPLUSRounded1c`
- **Korean**: `NotoSansKR`
- **Chinese Simplified**: `NotoSansSC`
- **Chinese Traditional**: `NotoSansTC`

If your language looks best with a companion font, specify it in `font.sansStack`. You can also include custom font files inside your language folder and reference them via `font.customFontUrl`.

---

## 🗂️ Translation Namespaces

`translations.json` is organized into modular namespaces:

- `common`: Global buttons, statuses, common actions (Save, Cancel, Close, Search...)
- `nav`: Sidebar & dock navigation buttons and tooltips
- `home`: Search bar, category filters, and empty state cards
- `titleBar`: Window controls and top bar items
- `statusBar`: Status indicators for AI workloads, terminal, browser
- `card`: Card headers, footers, action buttons, and card menus (Installed, Uninstalled, Options, Danger Zone, Updates)
- `settings`: All settings pages, sections, toggles, dropdowns, and descriptions
- `modals`: Confirmation dialogs, update app prompt, restart warnings
- `modules`: Titles, descriptions, and category names for all AI modules (ComfyUI, Automatic1111, SillyTavern, etc.)
- `extensions`: Text for LynxHub extensions (Python Toolkit, package management, virtual environments)

---

## 🚀 How to Create and Test a New Language

1. Copy the `localization/template` folder:
   ```powershell
   Copy-Item -Recurse localization/template localization/my-lang
   ```
2. Edit `localization/my-lang/manifest.json` with your language details.
3. Translate the strings in `localization/my-lang/translations.json`.
4. Run LynxHub (`npm run dev:win32`).
5. Go to **Settings > General > Language** and select your language from the dropdown.
6. Verify texts, layout direction, and fonts live in the application!

---

## 📦 How to Publish Your Language

Anyone can share their translations:
1. **GitHub Repository**: Create a public repo with your `manifest.json` and `translations.json`.
2. **LynxHub Import**: In LynxHub, open **Settings > General > Language** and click **Import Language Pack** or **Open Localizations Folder** to install language packs directly into `%APPDATA%/LynxHub/Localizations/`.
