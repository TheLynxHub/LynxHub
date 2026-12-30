import type {TabContextMenuPayload, TerminateMultipleTabsPayload} from '@lynx_common/types';
import {
  BookmarkContextMenuPayload,
  BookmarkEditMenuPayload,
  BookmarkFolderMenuPayload,
} from '@lynx_common/types/bookmarks';
import type {
  BrowserExtensionActionState,
  BrowserExtensionContextMenuItem,
  BrowserExtensionInfo,
} from '@lynx_common/types/browserExtensions';
import {DownloadItemInfo} from '@lynx_common/types/downloadManager';
import {ContextMenuVolumeData, NavHistory, QuickWebSwitcherPayload} from '@lynx_common/types/ipc';
import type {ExtensionAnchorRect, ExtensionSourceWindow} from '@lynx_shared/ipc/browserExtensions';
import {ContextMenuParams} from 'electron';
import {ReactNode} from 'react';

import {MenuTypes} from './consts';

export type ZoomLayout = {id: string; factor: number};

export type RightClick = {
  id: number;
  contextMenuParams: ContextMenuParams | undefined;
  navigationHistory: NavHistory;
  extensionItems?: BrowserExtensionContextMenuItem[];
};

export type BrowserExtensionsMenuPayload = {
  anchor: ExtensionAnchorRect;
  sourceWindow: ExtensionSourceWindow;
  extensions?: BrowserExtensionInfo[];
  actionStates?: BrowserExtensionActionState[];
};

export type ExtensionIconMenuPayload = {
  extensionId: string;
  anchor: ExtensionAnchorRect;
  sourceWindow: ExtensionSourceWindow;
  extension?: BrowserExtensionInfo;
  actionState?: BrowserExtensionActionState;
};

export type RightClickParams = {
  hasLinkItems: boolean;
  hasImageItems: boolean;
  hasTextSelection: boolean;
  hasEditItems: boolean;
  isActionsAvailable: boolean;
};

export type PromptWindow = {message: string; defaultValue?: string};
export type AlertWindow = {message: string};
export type ConfirmWindow = {message: string};

export type ContextState = {
  activeLayout: MenuTypes | undefined;
  targetID: string;
  selectedText: string;

  browserScale: ZoomLayout;
  browserVolume: ContextMenuVolumeData;
  promptWindow: PromptWindow;

  rightClick: RightClick;
  rightClickParams: RightClickParams;
  alertWindow: AlertWindow;
  confirmWindow: ConfirmWindow;
  downloads: DownloadItemInfo[];
  bookmarkContextMenu?: BookmarkContextMenuPayload;
  bookmarkFolderMenu?: BookmarkFolderMenuPayload;
  bookmarkEditMenu?: BookmarkEditMenuPayload;
  tabContextMenu?: TabContextMenuPayload;
  terminateMultipleTabs?: TerminateMultipleTabsPayload;
  quickWebSwitcher?: QuickWebSwitcherPayload;
  browserExtensionsMenu?: BrowserExtensionsMenuPayload;
  extensionIconMenu?: ExtensionIconMenuPayload;
  bookmarkTooltip?: {title: string; url: string};
  linkPreviewUrl?: string;
};

export type NavBtnProps = {icon?: ReactNode; onPress?: () => void; className?: string; isDisabled?: boolean};
