import type {BrowserExtensionContextMenuItem} from '@lynx_common/types/browserExtensions';
import browserExtensionsIpc from '@lynx_shared/ipc/browserExtensions';
import {CheckIcon, PuzzleIcon} from '@solar-icons/react/bold-duotone';
import {AltArrowDownIcon, AltArrowRightIcon} from '@solar-icons/react/linear';
import type {ContextMenuParams} from 'electron';
import {memo, useCallback, useMemo, useState} from 'react';

import Separator from './Separator';
import {ActionButton, createActionHandler} from './Utils';

const MAX_NESTING_DEPTH = 6;

type ExtensionGroup = {
  extensionId: string;
  extensionName: string;
  extensionIcon?: string;
  items: BrowserExtensionContextMenuItem[];
};

function filterVisibleItems(items: BrowserExtensionContextMenuItem[]): BrowserExtensionContextMenuItem[] {
  const result: BrowserExtensionContextMenuItem[] = [];
  for (const item of items) {
    if (item.visible === false) continue;
    const children = item.children ? filterVisibleItems(item.children) : undefined;
    result.push({...item, children});
  }
  return result;
}

const ExtensionIcon = memo(({icon, name}: {icon?: string; name: string}) => {
  const [failed, setFailed] = useState(false);

  if (icon && !failed) {
    return (
      <img
        alt={name}
        src={icon}
        onError={() => setFailed(true)}
        className="size-4 shrink-0 rounded-xs object-contain"
      />
    );
  }
  return <PuzzleIcon className="size-4 shrink-0 text-accent" />;
});

ExtensionIcon.displayName = 'ExtensionIcon';

function renderLeadingIndicator(item: BrowserExtensionContextMenuItem, showExtensionIcon: boolean) {
  if (item.type === 'checkbox') {
    return (
      <span className="flex size-4 shrink-0 items-center justify-center">
        {item.checked && <CheckIcon className="size-3.5 text-accent" />}
      </span>
    );
  }
  if (item.type === 'radio') {
    return (
      <span
        className={
          'flex size-3.5 shrink-0 items-center justify-center rounded-full border ' +
          (item.checked ? 'border-accent' : 'border-muted/60')
        }>
        {item.checked && <span className="size-1.5 rounded-full bg-accent" />}
      </span>
    );
  }
  if (showExtensionIcon) {
    return <ExtensionIcon icon={item.extensionIcon} name={item.extensionName} />;
  }
  return <span className="size-4 shrink-0" />;
}

type EntryProps = {
  item: BrowserExtensionContextMenuItem;
  webContentsId: number;
  params: ContextMenuParams;
  showExtensionIcon: boolean;
  depth: number;
};

const ExtensionMenuEntry = memo(({item, webContentsId, params, showExtensionIcon, depth}: EntryProps) => {
  const [expanded, setExpanded] = useState(false);

  const hasChildren = Boolean(item.children && item.children.length > 0 && depth < MAX_NESTING_DEPTH);

  const handleLeafPress = useCallback(
    () =>
      createActionHandler(() => {
        browserExtensionsIpc.clickContextMenuItem({
          extensionId: item.extensionId,
          menuItemId: item.id,
          webContentsId,
          params,
        });
      })(),
    [item.extensionId, item.id, webContentsId, params],
  );

  if (item.type === 'separator') {
    return <Separator />;
  }

  if (hasChildren) {
    return (
      <div className="flex flex-col gap-y-0.5">
        <div
          onKeyDown={e => {
            if (item.enabled !== false && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              setExpanded(prev => !prev);
            }
          }}
          className={
            'flex w-full shrink-0 items-center justify-between gap-x-2 rounded-xl px-3 py-2 text-sm ' +
            (item.enabled === false
              ? 'pointer-events-none cursor-not-allowed opacity-40'
              : 'cursor-pointer transition-colors duration-100 hover:bg-surface-tertiary')
          }
          role="button"
          aria-expanded={expanded}
          aria-disabled={item.enabled === false}
          tabIndex={item.enabled === false ? -1 : 0}
          onClick={() => item.enabled !== false && setExpanded(prev => !prev)}>
          <div className="flex min-w-0 items-center gap-x-2">
            {renderLeadingIndicator(item, showExtensionIcon)}
            <span className="truncate">{item.title}</span>
          </div>
          {expanded ? (
            <AltArrowDownIcon className="size-3.5 shrink-0 text-muted" />
          ) : (
            <AltArrowRightIcon className="size-3.5 shrink-0 text-muted rtl:rotate-180" />
          )}
        </div>
        {expanded && (
          <div className="ms-3 flex flex-col gap-y-0.5 border-s border-border ps-1.5">
            {item.children!.map(child => (
              <ExtensionMenuEntry
                item={child}
                key={child.id}
                params={params}
                depth={depth + 1}
                showExtensionIcon={false}
                webContentsId={webContentsId}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <ActionButton
      title={item.title}
      onPress={handleLeafPress}
      isDisabled={item.enabled === false}
      icon={renderLeadingIndicator(item, showExtensionIcon)}
    />
  );
});

ExtensionMenuEntry.displayName = 'ExtensionMenuEntry';

type GroupRowProps = {
  group: ExtensionGroup;
  webContentsId: number;
  params: ContextMenuParams;
};

const ExtensionGroupRow = memo(({group, webContentsId, params}: GroupRowProps) => {
  const [expanded, setExpanded] = useState(false);

  // Single leaf item: render directly at top level with extension icon
  if (group.items.length === 1) {
    return (
      <ExtensionMenuEntry
        depth={0}
        params={params}
        item={group.items[0]}
        webContentsId={webContentsId}
        showExtensionIcon
      />
    );
  }

  // Multiple top-level items from the same extension: group under expandable extension submenu
  return (
    <div className="flex flex-col gap-y-0.5">
      <div
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded(prev => !prev);
          }
        }}
        className={
          'flex w-full shrink-0 cursor-pointer items-center justify-between gap-x-2 rounded-xl ' +
          'px-3 py-2.5 text-sm transition-colors duration-100 hover:bg-surface-tertiary'
        }
        tabIndex={0}
        role="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(prev => !prev)}>
        <div className="flex min-w-0 items-center gap-x-2">
          <ExtensionIcon icon={group.extensionIcon} name={group.extensionName} />
          <span className="truncate">{group.extensionName}</span>
        </div>
        {expanded ? (
          <AltArrowDownIcon className="size-3.5 shrink-0 text-muted" />
        ) : (
          <AltArrowRightIcon className="size-3.5 shrink-0 text-muted rtl:rotate-180" />
        )}
      </div>

      {expanded && (
        <div className="ms-3 flex flex-col gap-y-0.5 border-s border-border ps-1.5">
          {group.items.map(item => (
            <ExtensionMenuEntry
              depth={1}
              item={item}
              key={item.id}
              params={params}
              showExtensionIcon={false}
              webContentsId={webContentsId}
            />
          ))}
        </div>
      )}
    </div>
  );
});

ExtensionGroupRow.displayName = 'ExtensionGroupRow';

type ExtensionItemsProps = {
  id: number;
  params: ContextMenuParams;
  items?: BrowserExtensionContextMenuItem[];
};

/**
 * Renders Chrome/Edge browser extension context menu items inside LynxHub's custom right-click menu.
 */
const ExtensionItems = memo(({id, params, items}: ExtensionItemsProps) => {
  const groups = useMemo<ExtensionGroup[]>(() => {
    if (!items || items.length === 0) return [];
    const visible = filterVisibleItems(items);
    if (visible.length === 0) return [];

    const map = new Map<string, ExtensionGroup>();
    for (const item of visible) {
      const existing = map.get(item.extensionId);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(item.extensionId, {
          extensionId: item.extensionId,
          extensionName: item.extensionName,
          extensionIcon: item.extensionIcon,
          items: [item],
        });
      }
    }
    return Array.from(map.values());
  }, [items]);

  if (groups.length === 0) return null;

  return (
    <>
      {groups.map(group => (
        <ExtensionGroupRow group={group} params={params} webContentsId={id} key={group.extensionId} />
      ))}
      <Separator />
    </>
  );
});

ExtensionItems.displayName = 'ExtensionItems';

export default ExtensionItems;
