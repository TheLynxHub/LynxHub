# Tabs And Modals

## Scope

Use this reference when changing tab creation/switch/removal behavior, how tab contents render, or how tab-scoped modals open/close/hide per active tab.

## Code Map

- Tab state and actions: `src/renderer/mainWindow/redux/reducers/tabs.ts`
- Tab list UI: `src/renderer/mainWindow/layouts/tabs/index.tsx`
- Single tab item: `src/renderer/mainWindow/layouts/tabs/Item.tsx`
- Tab removal and modal helpers: `src/renderer/mainWindow/layouts/tabs/utils.tsx`
- Content routing per tab: `src/renderer/mainWindow/layouts/AppPages.tsx`
- Default tab data: `src/renderer/mainWindow/utils/constants.tsx`
- Modal state and actions: `src/renderer/mainWindow/redux/reducers/modals.ts`
- Tab modal registry and lifecycle hook:
`src/renderer/mainWindow/components/modals/tabModalRegistry.ts`,
`src/renderer/mainWindow/components/modals/useTabModalManager.ts`

## Tabs: Runtime Model

- `tabs` slice stores:
`tabs[]`, `activeTab`, `activePage`, `prevTab`.
- Tab IDs must be unique. `addTab` uses suffixing (`base`, `base_1`, ...).
- Active page is derived from active tab's `pageID`.
- If active tab is removed:
select neighbor tab by index, or fallback to `defaultTabItem`.
- If list is emptied, reducer re-inserts `defaultTabItem`.

## Tabs: Render Flow

- `AppPages` maps all tabs and decides what to render per tab ID.
- If tab has a running card (`cards.runningCard` matched by `tabId`):
render session view (`SessionView` or extension replacement container).
- Else render a static page from `PageComponents` by `tab.pageID`.
- Running views use `block/hidden` by active tab.
- Static pages use the `Page` wrapper (`show` prop) with fade transition and delayed `hidden`.

## Tab Removal Side Effects (Critical)

`useRemoveTab` in `layouts/tabs/utils.tsx` is the canonical teardown path.
When removing tab `tId`:

1. Stop PTY if running card exists and `type !== browser`.
2. If removed active tab has progress, clear taskbar progress (`setProgressBar(-1)`).
3. Dispatch:
- `tabsActions.removeTab(tId)`
- `modalActions.removeAllModalsForTabId({tabId: tId})`
- `cardsActions.stopRunningCard({tabId: tId})` (also removes browser view)
- `volumeActions.removeTab(tId)`

Do not bypass this path when implementing new close behaviors.

## Modal Architecture

### State Shape

- Most card modals are arrays keyed by `tabID`, not single objects.
- Open actions append `{...payload, isOpen: true}`.
- Close actions set `isOpen=false` for the tab.
- Remove actions physically remove by `tabID`.

### Lifecycle Hooks

- Open helpers: `useTabModalOpen` and `useTabModalManager.openModal(key, payload, scope)`.
- Close helpers: `useTabModalClose`.
- Visibility helpers: `useTabModalLifecycle` uses `useTabVisibility(tabID)` and passes `show` class (`flex` or `hidden`) into modal wrapper/backdrop classNames.

Result:

- Modal state can exist for many tabs.
- Only active tab's modal is visually shown.
- Switching tabs hides non-active modal without losing data.

### Registry Contract

To add a new tab-scoped modal:

1. Add reducer state + `openX/closeX/removeX`.
2. Register in `tabModalRegistry`.
3. Use `useTabModalLifecycle('key', tabID)` in modal component.
4. Ensure tab close cleanup includes your modal (either explicit list or reuse `removeAllModalsForTabId` pattern).

## High-Risk Areas

- `tabsActions.removeTab` behavior when list size is 1.
- `AppPages` logic deciding running view vs static page.
- `removeAllModalsForTabId` maintenance when adding new tab-scoped modal arrays.
- Any direct call to `tabsActions.removeTab` from outside `useRemoveTab`.

## Safe Change Checklist

- Create tab: verify ID uniqueness and correct `activePage`.
- Switch tab: verify `prevTab` and title/terminal flags update.
- Remove tab: verify PTY stopped, browser removed, modal state removed, volume state removed.
- Modal close animation: verify close then delayed remove still runs.
- Tab switch with open modal: verify modal hides/shows with active tab changes.
