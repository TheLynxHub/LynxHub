import type {
  BrowserExtensionActionState,
  BrowserExtensionError,
  BrowserExtensionInfo,
  BrowserExtensionInstallProgress,
  BrowserExtensionsSettings,
} from '@lynx_common/types/browserExtensions';
import {createSlice, PayloadAction} from '@reduxjs/toolkit';
import {useSelector} from 'react-redux';

import type {RootState} from '../store';

export type PendingExtensionManageAction = {
  action: 'manage' | 'install' | 'details';
  extensionId?: string;
} | null;

export type BrowserExtensionsState = {
  extensions: BrowserExtensionInfo[];
  actionStates: Record<string, BrowserExtensionActionState>;
  settings: BrowserExtensionsSettings;
  openPopupExtensionId: string | null;
  installProgress: BrowserExtensionInstallProgress | null;
  pendingManageAction: PendingExtensionManageAction;
  isLoaded: boolean;
};

type BrowserExtensionsStateValueByKey = {
  [K in keyof BrowserExtensionsState]: BrowserExtensionsState[K];
};

export const defaultBrowserExtensionsSettings: BrowserExtensionsSettings = {
  enabled: true,
  autoUpdate: true,
  enableInQuickWeb: true,
  developerMode: false,
};

const initialState: BrowserExtensionsState = {
  extensions: [],
  actionStates: {},
  settings: defaultBrowserExtensionsSettings,
  openPopupExtensionId: null,
  installProgress: null,
  pendingManageAction: null,
  isLoaded: false,
};

const MAX_STORED_ERRORS_PER_EXTENSION = 100;

const browserExtensionsSlice = createSlice({
  name: 'browserExtensions',
  initialState,
  reducers: {
    setExtensions: (state, action: PayloadAction<BrowserExtensionInfo[]>) => {
      state.extensions = action.payload;
      state.isLoaded = true;
    },
    setActionStates: (state, action: PayloadAction<BrowserExtensionActionState[]>) => {
      const next: Record<string, BrowserExtensionActionState> = {};
      for (const item of action.payload) {
        next[item.extensionId] = item;
      }
      state.actionStates = next;
    },
    setSettings: (state, action: PayloadAction<BrowserExtensionsSettings>) => {
      state.settings = action.payload;
    },
    setOpenPopupExtensionId: (state, action: PayloadAction<string | null>) => {
      state.openPopupExtensionId = action.payload;
    },
    setInstallProgress: (state, action: PayloadAction<BrowserExtensionInstallProgress | null>) => {
      state.installProgress = action.payload;
    },
    addExtensionError: (state, action: PayloadAction<{extensionId: string; error: BrowserExtensionError}>) => {
      const {extensionId, error} = action.payload;
      const target = state.extensions.find(ext => ext.id === extensionId);
      if (!target) return;
      if (target.errors.some(existing => existing.id === error.id)) return;
      target.errors.push(error);
      if (target.errors.length > MAX_STORED_ERRORS_PER_EXTENSION) {
        target.errors = target.errors.slice(-MAX_STORED_ERRORS_PER_EXTENSION);
      }
    },
    setPendingManageAction: (state, action: PayloadAction<PendingExtensionManageAction>) => {
      state.pendingManageAction = action.payload;
    },
    setLoaded: (state, action: PayloadAction<boolean>) => {
      state.isLoaded = action.payload;
    },
  },
});

export const useBrowserExtensionsState = <K extends keyof BrowserExtensionsState>(
  key: K,
): BrowserExtensionsStateValueByKey[K] => useSelector((state: RootState) => state.browserExtensions[key]);

export const browserExtensionsActions = browserExtensionsSlice.actions;

export default browserExtensionsSlice.reducer;
