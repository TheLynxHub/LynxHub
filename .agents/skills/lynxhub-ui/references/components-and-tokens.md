# LynxHub UI Components & Theme Tokens

## Custom Theme Tokens (`src/renderer/mainWindow/index.css` & `shared/styles.css`)

- **Brand & Surface Colors**:
  - `LynxOrange` (`#ff5f00`), `LynxNearBlack` (`#191919`), `LynxRaisinBlack` (`#212121`)
  - `LynxBlue` (`var(--color-LynxBlue)`), `LynxPurple` (`var(--color-LynxPurple)`)
  - `LynxWhiteSecond` (`#f6f6f6`), `LynxWhiteThird` (`#ececec`), `LynxWhiteFourth` (`#e1e1e1`), `LynxWhiteFifth` (`#d0d0d0`)
  - `DarkGray` (`#424242`)
  - Semantic tokens: `accent`, `muted`, `semi-muted` (`--semi-muted`), `surface`, `surface-secondary`, `surface-tertiary`, `overlay`, `foreground`, `danger`, `warning`, `success`
- **Fonts**:
  - `font-Nunito` (`--font-sans-stack`, default on `html`/`body`)
  - `font-JetBrainsMono` (`--font-mono-stack`, use for commands, paths, IDs, code)
- **Utility Classes**:
  - `.draggable` / `.notDraggable`: Electron `-webkit-app-region: drag | no-drag`
  - `.select-text`: Re-enables text selection (global `*` disables `-webkit-user-select`)
  - `.scrollbar-hide`: Hides scrollbars cross-platform
  - `.bg-installed` / `.bg-uninstalled`: Radial card spotlight backgrounds

## Toast API (`src/renderer/mainWindow/layouts/ToastProviders.tsx`, `src/common/utils/toast.ts`)

Import `topToast` or `bottomToast` from `@lynx/layouts/ToastProviders`:

```tsx
topToast.success('Done');
topToast.danger('Failed', {description: error.message});
topToast.info('Heads up', {timeout: 5000});
topToast.warning('Check path');
topToast.promise(asyncTask(), {
  loading: 'Working...',
  success: 'Completed',
  error: err => err.message,
});
```

Available queue controls on `topToast` / `bottomToast`: `close(key)`, `clear()`, `pauseAll()`, `resumeAll()`, `getQueue()`.

## Modal & Overlay Rules

- **Global App Modals**: Mounted in `src/renderer/mainWindow/components/modals/index.tsx` (`RestartModal`, `StarRepoModal`, `UpdateApp`, `UpdatingNotification`, plus extension `addModal`).
- **Tab-Scoped Modals**: Wrap in `<TabModal>` or `<TabAlertDialog>`.
  - Resolves container via `explicitTabId ?? useCurrentTabId() ?? anchor.closest('[id$="_wrapper"]') ?? document.body`.
  - Uses `isDismissable={false}` on HeroUI `Modal.Backdrop` with custom `mousedown`+`click` backdrop matching so dragging text inside a dialog doesn't accidentally close it.
- **Card Overlays**: Open/close state lives in per-card Zustand store (`useCardStore`: `openOverlay(key)`, `closeOverlay(key)`, `isOverlayOpen(key)`).
- **Frameless Child Windows**: Wrap root in `<HeroUIProvider>` (`@lynx_shared/HeroUIProvider`) which attaches `.dark` or `.light` and `text-foreground` via `useDocumentDarkMode()`.

## Settings Search Integration

1. Built-in sections use `<SettingsSection id="settings_<section>" title={...}>`.
2. Add comprehensive English keywords for every new setting under its section key in `BUILTIN_SECTION_SEARCH_TEXTS` (`src/renderer/mainWindow/pages/settings/SettingsSearchRegistry.ts`).
3. Wrap individual settings controls in `<SettingsFilterItem searchTexts={[labelText, descriptionText, ...keywords]}>` and highlight matched text with `<SettingsSearchHighlight text={...} />`.
4. Dynamic/extension sections without an entry in `BUILTIN_SECTION_SEARCH_TEXTS` are indexed automatically via `MutationObserver` in `useRegisterSectionSearch`.

## ESLint & Prettier Traps to Avoid

- `simple-import-sort/imports` & `simple-import-sort/exports`: keep imports sorted cleanly (side-effect imports -> packages -> aliases -> relative).
- `perfectionist/sort-jsx-props`: sort JSX props by line length ascending (`multiline` -> `unknown` -> `shorthand`).
- `jsx-a11y/alt-text`: every `<img>` and `<Avatar.Image>` needs an `alt` attribute.
- `max-len`: keep lines <= 120 chars (comments are ignored, code/JSX lines are NOT — extract long `className` strings to local constants when needed).
- `prettier`: single quotes, no spaces inside `{a: 1}`, `>` on the same line as the last JSX prop (`bracketSameLine: true`), no parens on single-arg arrow functions (`x => x`).
