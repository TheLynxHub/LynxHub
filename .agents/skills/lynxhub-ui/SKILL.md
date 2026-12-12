---
name: lynxhub-ui
description: Build and style LynxHub React UI components cleanly with HeroUI v3, Tailwind CSS v4, house components (TabModal, TabAlertDialog, LynxTooltip, LynxSwitch, SettingsSection, SettingsFilterItem, EmptyStateCard, DescriptionGrid, MarkdownViewer), toasts, Solar Icons, and ESLint JSX rules. Use whenever creating or editing `.tsx` files, modals, settings items, or styles in `src/renderer/**`.
---

# LynxHub UI & HeroUI v3 Guide

Before editing any `.tsx` file, ALWAYS load the `heroui-react` skill (or `heroui-react` MCP) to verify current HeroUI v3 component APIs.

## Quick Rules (Avoid 90% of Lint & UI Bugs)

1. **Tab-Scoped Modals**: Use `<TabModal>` (`components/TabModal.tsx`) or `<TabAlertDialog>` (`components/TabAlertDialog.tsx`) inside main-window views — never raw `Modal` without scoping. Inside a dialog body, nested popovers automatically re-portal to `document.body`.
2. **Icons**: Call `solar-icons` MCP first -> import from `@solar-icons/react/<style>` (`bold-duotone` primary; `linear`/`outline` for line icons; `*Icon` suffix). Never import from `@solar-icons/react` root or use `import * as`. Fallback: `lucide-react`; brand logos: `@icons-pack/react-simple-icons`.
3. **Localization**: Never hardcode UI strings — use `const {t, direction} = useTranslation()` and `t('nested.key', 'Default English')`. Use logical Tailwind spacing (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`) for RTL.
4. **Settings Search**: If adding/modifying a setting under `pages/settings/items/**`:
   - Wrap the control in `<SettingsFilterItem searchTexts={[label, desc, 'keywords...']}>`.
   - Use `<SettingsSearchHighlight text={...} />` on labels/descriptions.
   - Add keywords to `BUILTIN_SECTION_SEARCH_TEXTS` in `pages/settings/SettingsSearchRegistry.ts` when adding a built-in section ID.
5. **ESLint JSX Prop Order (`perfectionist/sort-jsx-props`)**: Order JSX attributes **ascending by line length**, grouped as:
   1) multiline props -> 2) single-line props (`a={x}`) -> 3) shorthand boolean props (`isDisabled`).
6. **Child Windows**: Wrap child-window root in `<HeroUIProvider>` (`src/renderer/shared/HeroUIProvider.tsx`) and import `@lynx_shared/styles.css`.
7. **Fonts**: `Nunito` (with script companions) is global via `--font-sans-stack`. Always use `font-JetBrainsMono` for monospace/code/paths.

## House Components Map (`src/renderer/mainWindow/components/`)

| Component | When to use |
| --- | --- |
| `TabModal` | Standard modal scoped to the active tab (`size="cover"` default, `isOpen`, `onOpenChange`, `isDismissable`) |
| `TabAlertDialog` | Destructive/confirmation alert dialog scoped to tab (`trigger`, `isOpen`, `onOpenChange`, `size="md"`) |
| `LynxTooltip` | Tooltip wrapped with `UNSAFE_PortalProvider` to `document.body` (`content`, `delay`, `isDisabled`, `triggerClassName`) |
| `LynxSwitch` | Settings toggle card (`enabled`, `onEnabledChange`, `title`, `description`, `icon`, `thumbIcon`, `variant`) |
| `SettingsSection` | Settings card wrapper (`id`, `title`, `description`, `icon`, `titleColor`, `itemsCenter`) — auto-registers section search |
| `SettingsFilterItem` | Filters setting row by active search value (`searchTexts`) |
| `EmptyStateCard` | Empty state HeroUI `Card` (`icon`, `title`, `description`, `action`, `variant`) |
| `DescriptionGrid` | Key-value info grid (`title`, `items: {key, label, content}[]`, `columns: 1 \| 2 \| 3`) |
| `CopyClipboard` | Copy button with feedback (`contentToCopy`, `tooltipTitle`) |
| `MarkdownViewer` | GitHub/raw markdown renderer (`url`, `urlType: 'repository' \| 'raw'`, `rounded`, `showBackground`) |
| `OpenDialog` | Path picker with empty-dir + app-folder safety check (`dialogType`, `directory`, `setDirectory`, `onValidityChange`) |
| `topToast` / `bottomToast` | Toast queues from `@lynx/layouts/ToastProviders` (`.success`, `.danger`, `.info`, `.warning`, `.promise`) |

## Prohibited HeroUI v2 Tokens -> v3 Replacements

| Never Use (v2) | Use Instead (v3 + Tailwind v4) |
| --- | --- |
| `text-tiny`, `text-small`, `text-medium`, `text-large` | `text-xs`, `text-sm`, `text-base`, `text-lg` |
| `rounded-small`, `rounded-medium`, `rounded-large` | `rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-2xl`, `rounded-3xl` |
| `border-small`, `border-medium`, `border-large` | `border`, `border-2` |
| `primary`, `secondary` color tokens | `accent`, `default`, `muted`, `semi-muted`, `LynxPurple`, `LynxBlue`, `LynxOrange` |
| `content1` .. `content4` | `surface`, `surface-secondary`, `surface-tertiary`, `surface-quaternary`, `overlay` |
| `default-500`, `warning-600`, `danger-700`, `primary-50` | `accent`, `warning`, `danger`, `success`, `muted`, `text-foreground/80`, `bg-danger/10` |
| `transition-background`, `transition-colors-opacity` | `transition-colors`, `transition-opacity`, `transition-all` |

## Minimal ESLint-Compliant Pattern

```tsx
import {Button, Modal} from '@heroui/react';
import TabModal from '@lynx/components/TabModal';
import {topToast} from '@lynx/layouts/ToastProviders';
import {useTranslation} from '@lynx_shared/localization';
import {CheckCircleIcon} from '@solar-icons/react/bold-duotone';
import {useCallback} from 'react';

type Props = {isOpen: boolean; onOpenChange: (open: boolean) => void};

export default function ExampleModal({isOpen, onOpenChange}: Props) {
  const {t} = useTranslation();

  const onSave = useCallback(() => {
    topToast.success(t('common.saved', 'Saved'));
    onOpenChange(false);
  }, [onOpenChange, t]);

  return (
    <TabModal size="md" isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Header>
        <Modal.Heading className="flex items-center gap-x-2">
          <CheckCircleIcon className="size-5 text-accent" />
          <span>{t('example.title', 'Example')}</span>
        </Modal.Heading>
      </Modal.Header>
      <Modal.Body>
        <p className="text-sm text-muted">{t('example.body', 'Describe the action here.')}</p>
      </Modal.Body>
      <Modal.Footer>
        <Button size="sm" variant="primary" onPress={onSave}>
          {t('common.save', 'Save')}
        </Button>
      </Modal.Footer>
    </TabModal>
  );
}
```

## Validate

```bash
npm run validate:web
```

For full token catalog, CSS utility classes, and toast details, see [references/components-and-tokens.md](references/components-and-tokens.md).
