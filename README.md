<div align="center">

<br/>

<img height="112" alt="LynxHub Logo" src="src/renderer/shared/public/LynxHub.png">

# LynxHub

**Cross-platform desktop workspace for local AI tools, built with an integrated terminal, embedded browser, and plugin runtime.**

[![GitHub Metrics](https://assets.lynxhub.app/statics/row1-metrics.svg?v4)](https://github.com/TheLynxHub/LynxHub/releases)

[![Website](https://assets.lynxhub.app/statics/link-website.svg?v4)](https://lynxhub.app)
[![Docs](https://assets.lynxhub.app/statics/link-docs.svg?v4)](https://docs.lynxhub.app)

[![Discord](https://assets.lynxhub.app/statics/button-discord.svg?v4)](https://discord.gg/e8rBzhtcnK)

<br/>

![LynxHub Main Workspace](readme/lynxhub_screenshot.png)

</div>

Running local AI tools usually means juggling separate terminal windows, browser tabs, Git repositories, virtual environments, and startup scripts. LynxHub brings them into one tabbed desktop application where each tool keeps its own install directory, launch arguments, PTY shell, and Chromium WebUI view.

**Jump to:** [Terminal](#terminal) · [Browser & QuickWeb](#browser-and-quickweb) · [AI Tools & Launch Control](#ai-tools-and-launch-control) · [Extensions & Modules](#extensions-and-modules) · [Workspace, Localization & Performance](#workspace-localization-and-performance) · [Installation](#installation) · [Development](#development-and-architecture)

![Separator](https://assets.lynxhub.app/statics/separator.svg)

## Terminal

LynxHub runs `node-pty` and `xterm.js` with shell integration across PowerShell, Zsh, and Bash. Long model downloads, dependency builds, and server logs stay navigable in the same tab as the WebUI they serve.

![LynxHub Terminal](readme/lynxhub_terminal.png)

### Shell Integration & Command Awareness

- Track commands through OSC `633` and `133` sequences. Gutter dots show whether each command is running, succeeded, failed, or was cancelled, and clicking a dot lets you inspect its exit code and duration, copy the command or only its output, or re-run it.
- Keep the active command header pinned via sticky scroll while reading long logs, jump between commands with `Alt+Up` / `Alt+Down`, or select an entire command output block with a hotkey.
- Watch elapsed runtime (`Running: Xs` / `Took Xs`) in the session bar and mirror terminal progress indicators directly onto the tab and OS taskbar.

### Links, Stickers & PTY Controls

- Click web URLs, OSC `8` hyperlinks, `file://` URIs, IPv4 addresses, Windows/Unix paths, and relative `:line:col` paths with hover tooltips to copy, open in an embedded LynxHub tab, or launch your system browser.
- Toggle optional line numbers or pin color-coded notes, badges, and timers (**Terminal Stickers**) onto buffer rows and columns that scroll with output.
- Search scrollback with overview-ruler markers, send selected text straight to Google, DuckDuckGo, Reddit, ChatGPT, Perplexity, or Claude, bind up to 6 quick-command toolbar macros to custom hotkeys, switch folders from persistent `cd` history, and export output to `.txt`.
- Render through WebGL (with Canvas fallback), `JetBrainsMono` ligatures, Unicode 11 support, optional error/warning output colorizing, 16 ms IPC output batching with flow control, configurable Windows ConPTY (`auto`, `on`, `off`), and automated `Ctrl+C` / `Y` exit handling.

![Separator](https://assets.lynxhub.app/statics/separator.svg)

## Browser and QuickWeb

Every AI card or standalone session pairs its terminal with an embedded Chromium `WebContentsView` backed by encrypted local storage, bookmarks, and a desktop-wide floating window.

![LynxHub Embedded Browser](readme/lynxhub_browser.png)

### Embedded Browser

Terminal output is scanned automatically for local WebUI addresses so you can jump from startup logs to the running interface inside the same tab. You can also open standalone Browser, Terminal, or split Browser + Terminal tabs from the Home bar, or `Ctrl+Click` any installed card for a clean dual session in its directory.

- **Address bar & Bookmarks Bar:** Highlights the domain portion, autocompletes from history, favorites, and bookmarks, and stars tabs with `Ctrl+D`. The drag-reorderable Bookmarks Bar handles nested folders, icon-only pins, hover tooltips, configurable visibility (`always`, `browser only`, `hidden`), and opening items as browser-only or dual tabs.
- **Audio, zoom, find & downloads:** Set volume per tab independently (including `<audio>` and `<video>` elements), toggle per-tab or global mute, zoom from `10%` to `300%`, use Find in Page (`Ctrl+F` / `Cmd+F`), preview links on hover, switch User-Agent presets (`LynxHub`, `Chrome`, `Electron`, or custom), and track files in the Download Manager.
- **Context menu & safeStorage:** Right-click offers Back/Forward/Reload, spellcheck suggestions, saving or copying images, reverse image search, searching highlighted text, and Element Inspector. Page `alert()`, `confirm()`, and `prompt()` dialogs render inside an overlay without locking the window, and WebRTC screen sharing lets you pick a window or screen with optional audio. History, favorites, and favicons are encrypted in SQLite via Electron `safeStorage`.

### QuickWeb Floating Window

Press `Alt+W` (customizable in Settings) from anywhere on your system to toggle a standalone floating browser window. QuickWeb supports Always on Top, auto-hide when focus leaves, keeping preloaded views warm in memory for instant reopening, importing URLs from bookmarks or history, and running on either your shared browser session or an isolated sandbox profile.

![LynxHub QuickWeb Floating Window](readme/lynxhub_quickweb.png)

![Separator](https://assets.lynxhub.app/statics/separator.svg)

## AI Tools and Launch Control

AI WebUIs, coding agents, and utilities live across categorized library pages (`Home`, `Image Generation`, `Text Generation`, `Audio Generation`, `Agents`, `Tools`, `Games`, and `Others`) with fuzzy search, pinned cards, recently used history, and card duplication when a single installation needs separate launch profiles.

![LynxHub AI Tools and Launch Control](readme/lynxhub_launch_control.png)

### Installation & Git Management

Guided installers let you choose an install path, target branch, single-branch mode, and shallow clone depth while showing progress on the taskbar, or link an existing local directory without re-downloading. From any installed card, the Git manager handles repository info, branch switching, the last 50 commits with links, unshallowing clones, stash drops, hard resets, rendered `README` previews, and disk usage details.

### Launch Flags, Presets & Per-Tool Extensions

- Configure startup flags visually with switches, dropdowns, inputs, and path pickers, inspect a live command preview, save named presets, set global or per-card custom flags, or paste raw CLI flags from the clipboard to parse them automatically.
- Override default launch commands, attach terminal scripts to run beforehand, and open selected folders or configuration files automatically on start.
- Clone tool extensions from URL or clipboard into an interface's extension directory, toggle individual extensions on or off, run scheduled update checks, batch-update extensions, and send unused ones to trash or permanent deletion.

![Separator](https://assets.lynxhub.app/statics/separator.svg)

## Extensions and Modules

LynxHub separates tool definitions from core desktop extensions. Both install from `.7z` release assets with automatic 2-version rollback rotation, check OS compatibility and API semver compatibility before loading, support local dev overrides, and can be bypassed with `--unload-plugins` when troubleshooting.

![LynxHub Extensions and Modules](readme/lynxhub_plugins.png)

| Layer          | Purpose                                                                                                                                                       | API Version |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| **Modules**    | Provide AI app catalogs, install/update steppers, visual argument schemas, CLI parsers, URL matchers, and card actions                                        | `2.1.0`     |
| **Extensions** | Inject React UI across navigation, titlebar, status bar, card menus, custom pages, Tools cards, tray items, Redux slices, and IPC hooks via Module Federation | `2.2.0`     |

### Official Extensions

- [Python Toolkit](https://github.com/TheLynxHub/Python-Toolkit): Manage Python virtual environments (`venv`) and packages directly inside tool workflows.
- [Hardware Monitor](https://github.com/TheLynxHub/Hardware-Monitor): Live CPU, GPU, and RAM telemetry placed directly in the status bar.
- [Custom Actions](https://github.com/TheLynxHub/Custom-Actions): Add custom macro cards and shortcut workflows.
- [Skills Manager](https://github.com/TheLynxHub/Skills-Toolkit): Browse, edit, and organize AI coding agent skills in a visual UI.
- [AI News](https://github.com/TheLynxHub/AI-News): Read recent AI releases, papers, articles, and videos inside LynxHub.

### Official Modules

- [Local AI Collection](https://github.com/TheLynxHub/Local-AI-Collection): Multi-category suite of local AI tools with pre-configured installers, arguments, and extension management.

Plugin authoring guides are available at [docs.lynxhub.app](https://docs.lynxhub.app).

![Separator](https://assets.lynxhub.app/statics/separator.svg)

## Workspace, Localization, and Performance

| Area                          | Capabilities                                                                                                                                                                                                                                                    |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sessions & Crash Recovery** | Keep PTYs and webviews alive across tab switches, reorder tabs, reopen recently closed tabs, and back up snapshots to local SQLite (`WAL` mode). Configure startup behavior and crash recovery (`Always`, `Ask`, `Never`) per tab type.                         |
| **Languages & RTL**           | 37 built-in language packs with bundled scripts (`Nunito`, `Vazirmatn`, `Rubik`, `Prompt`, `Baloo 2`, `MPLUSRounded1c`, Noto Sans CJK), full RTL layout support, custom font overrides, and live import for `.json`, `.zip`, `.7z`, `.tar.gz`, or folder packs. |
| **Desktop Integration**       | Dark, Light, and System themes, configurable dock/taskbar/tray behavior, launch at login or minimized, Markdown viewer, and rebindable hotkeys for tabs, navigation, browser, and terminal quick commands.                                                      |
| **Performance & GPU Flags**   | Hardware acceleration, dedicated GPU selection, Skia Graphite, zero-copy buffers, GPU rasterization, hardware video decoding, WASM SIMD, parallel downloads, V8 heap limits, disk cache caps, and image cache cleanup.                                          |
| **Portability & Privacy**     | Windows and Linux portable builds store all databases, plugins, and config inside `LynxHub_Data/` beside the executable. Optional Sentry error reporting and breadcrumbs can be turned off in Settings.                                                         |

![Separator](https://assets.lynxhub.app/statics/separator.svg)

## Installation

Install [Git](https://git-scm.com/downloads) and, on Windows, [PowerShell 7+](https://github.com/PowerShell/PowerShell/releases/latest).

Download the build for your platform from [GitHub Releases](https://github.com/TheLynxHub/LynxHub/releases/latest):

- Windows: `x64`, `ARM64`, and Portable (`x64` / `ARM64`)
- Linux: `x64`, `ARM64`, and Portable (`x64` / `ARM64`)
- macOS: `x64` and `ARM64`

> [!NOTE]
> LynxHub is currently an unsigned macOS application. On first launch, right-click (or Control-click) `LynxHub.app`, choose **Open**, and confirm **Open** in the prompt (or allow it under System Settings -> Privacy & Security -> Open Anyway).

![Separator](https://assets.lynxhub.app/statics/separator.svg)

## Development and Architecture

LynxHub is built with Electron, React 19, TypeScript, HeroUI v3, Tailwind CSS v4, Redux Toolkit, Zustand, SQLite (`better-sqlite3` + Drizzle ORM), and `electron-vite`.

| Path                                       | Ownership                                                                                                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`src/main`](./src/main/README.md)         | Electron main process: OS integrations, PTY terminals, `WebContentsView` browser routing, Git operations, SQLite storage, plugin lifecycle, and IPC handlers |
| [`src/renderer`](./src/renderer/README.md) | React frontend: main window, unified preloaded overlay (`contextMenu.html`), QuickWeb floating window, splash loader, and standalone toasts                  |
| [`src/common`](./src/common/README.md)     | Shared TypeScript contracts, IPC channel constants, storage schemas, and cross-process helpers                                                               |
| [`localization`](./localization/README.md) | 37 built-in language packs, master templates, and the `scripts/localization.js` CLI                                                                          |

### Quick Start

Requires [Node.js LTS](https://nodejs.org/en/download) and [Git](https://git-scm.com/downloads). Native modules compile automatically during installation.

```bash
git clone https://github.com/TheLynxHub/LynxHub && cd LynxHub
npm install
npm run dev
```

Useful dev commands and shortcuts:

- `F12` toggles DevTools and `Ctrl+R` reloads the renderer; dev mode exposes CDP on port `9333`.
- `npm run validate` formats with Prettier and runs ESLint + `tsc` across Node and browser targets.
- `npm run i18n:check` audits translation coverage across all built-in languages.
- `npx tsx scripts/switchPlugin.ts --list` clones or switches optional local dev modules (`module/`) and extensions (`extension/`).
- `npm run build` compiles production bundles (`package.json` includes platform-specific `build:*` scripts).

Contributors and AI coding agents should read [AGENTS.md](./AGENTS.md) before modifying the codebase.

![Separator](https://assets.lynxhub.app/statics/separator.svg)

## Contributing and License

Pull requests, plugins, translations, and bug reports are welcome:

- **Core:** Bug fixes, terminal/browser work, UI updates, and storage/IPC improvements.
- **Plugins & Translations:** Custom modules/extensions, or new language packs via `npm run i18n:create -- <code>`.
- **Issues:** Bug reports and enhancement requests via [GitHub Issues](https://github.com/TheLynxHub/LynxHub/issues).

Licensed under the [AGPL-3.0 License](./LICENSE).

### Sponsors

[![GitHub Metrics](https://assets.lynxhub.app/statics/sponsors.svg?v4)](https://github.com/TheLynxHub/LynxHub/releases)

![Separator](https://assets.lynxhub.app/statics/separator.svg)

<div align="center">

[![Gmail](https://img.shields.io/badge/Gmail-D14836?style=for-the-badge&logo=gmail&logoColor=white)](mailto:kindofbrazy@gmail.com)
[![X](https://img.shields.io/badge/X-%23000000.svg?style=for-the-badge&logo=X&logoColor=white)](https://x.com/LynxHubAI)

**© 2026 LynxHub.**

</div>
