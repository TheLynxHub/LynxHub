import {bottomToast} from '@lynx/layouts/ToastProviders';
import {cardsActions} from '@lynx/redux/reducers/cards';
import {tabsActions} from '@lynx/redux/reducers/tabs';
import {AppDispatch, getStore} from '@lynx/redux/store';
import {formatLocalPathToUrl} from '@lynx_common/utils';
import {storageUtilsIpc} from '@lynx_shared/ipc/storage';
import {t} from '@lynx_shared/localization';
import AddBreadcrumb_Renderer from '@lynx_shared/sentry/Breadcrumbs';
import {useCallback, useEffect, useRef, useState} from 'react';
import {useDispatch} from 'react-redux';

import {FileTarget, getFileDirectory, getFileName, getFileTarget, getTerminalCommand} from './supportedFiles';

function getPathFromFile(file: File): string {
  if (window.webUtils?.getPathForFile) {
    try {
      const p = window.webUtils.getPathForFile(file);
      if (p) return p;
    } catch {
      // Fallback to file.path below
    }
  }
  return (file as unknown as {path?: string}).path || file.name || '';
}

interface DroppedItem {
  file: File;
  path: string;
  name: string;
  target: FileTarget;
}

/**
 * Hook to manage window-wide file drag-and-drop interactions.
 * Detects dragged files, displays an overlay, and routes files to Browser or Terminal tabs.
 */
export function useFileDragDrop() {
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0);
  const dispatch = useDispatch<AppDispatch>();

  const openDroppedFiles = useCallback(
    (files: FileList) => {
      if (!files || files.length === 0) return;

      AddBreadcrumb_Renderer(`DragDrop: Received ${files.length} items`);

      const fileList = Array.from(files);
      const supported: DroppedItem[] = [];
      const unsupported: {file: File; name: string}[] = [];

      fileList.forEach(file => {
        const filePath = getPathFromFile(file);
        const fileName = file.name || getFileName(filePath) || 'file';
        const target = getFileTarget(filePath || fileName);

        if (target) {
          supported.push({file, path: filePath, name: fileName, target});
        } else {
          unsupported.push({file, name: fileName});
        }
      });

      // Notify about unsupported files
      if (unsupported.length === 1) {
        bottomToast.warning(t('dragDrop.unsupportedFile', 'Unsupported File'), {
          description: t('dragDrop.unsupportedFileDesc', 'The file "{name}" cannot be opened directly in LynxHub.', {
            name: unsupported[0].name,
          }),
        });
      } else if (unsupported.length > 1) {
        bottomToast.warning(t('dragDrop.unsupportedFile', 'Unsupported Files'), {
          description: t(
            'dragDrop.unsupportedMultipleDesc',
            '{count} files could not be opened (unsupported format).',
            {count: unsupported.length},
          ),
        });
      }

      if (supported.length === 0) return;

      const store = getStore();
      const state = store.getState();
      const activeTab = state.tabs.activeTab;
      const currentRunning = state.cards.runningCard.find(c => c.tabId === activeTab);

      const canReuseCurrentBrowserTab =
        Boolean(currentRunning) &&
        currentRunning?.type === 'browser' &&
        currentRunning?.isEmptyRunning &&
        (!currentRunning?.customAddress || currentRunning?.customAddress === 'about:blank');

      supported.forEach((item, index) => {
        const openInBackground = index > 0;
        const newTabId = `tab_${Date.now()}_${index}_${Math.random().toString(36).substring(2, 6)}`;

        if (item.target === 'terminal') {
          const dir = getFileDirectory(item.path);
          const command = getTerminalCommand(item.path);

          dispatch(
            tabsActions.addTab({
              id: newTabId,
              title: item.name,
              pageID: 'terminal',
              isTerminal: true,
              isLoading: false,
              favIcon: {show: false, url: ''},
              background: openInBackground,
            }),
          );
          dispatch(
            cardsActions.addRunningTerminal({
              tabId: newTabId,
              dir: dir || undefined,
              commands: [command],
            }),
          );
          return;
        }

        // Browser target
        const fileUrl = formatLocalPathToUrl(item.path);

        if (index === 0 && canReuseCurrentBrowserTab) {
          dispatch(cardsActions.setRunningCardCustomAddress({tabId: activeTab, address: fileUrl}));
          dispatch(cardsActions.setRunningCardView({tabId: activeTab, view: 'browser'}));
          dispatch(tabsActions.setTabTitle({tabID: activeTab, title: item.name}));
          storageUtilsIpc.send.addBrowserRecent(fileUrl);
          return;
        }

        dispatch(
          tabsActions.addTab({
            id: newTabId,
            title: item.name,
            pageID: 'browser',
            isTerminal: false,
            isLoading: false,
            favIcon: {show: false, url: ''},
            background: openInBackground,
          }),
        );
        dispatch(
          cardsActions.addRunningEmpty({
            tabId: newTabId,
            type: 'browser',
          }),
        );
        dispatch(
          cardsActions.setRunningCardCustomAddress({
            tabId: newTabId,
            address: fileUrl,
          }),
        );
        storageUtilsIpc.send.addBrowserRecent(fileUrl);
      });

      if (supported.length === 1) {
        const single = supported[0];
        const toastTitle =
          single.target === 'terminal'
            ? t('dragDrop.runningInTerminal', 'Running in Terminal')
            : t('dragDrop.openedInBrowser', 'Opened in Browser');
        bottomToast.success(toastTitle, {description: single.name});
      } else {
        bottomToast.success(t('dragDrop.openedFiles', 'Files Opened'), {
          description: t('dragDrop.openedFilesCount', '{count} files opened in tabs', {count: supported.length}),
        });
      }
    },
    [dispatch],
  );

  useEffect(() => {
    const handleDragEnter = (e: DragEvent) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        dragCounterRef.current += 1;
        setIsDragging(true);
      }
    };

    const handleDragOver = (e: DragEvent) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const handleDragLeave = (e: DragEvent) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        dragCounterRef.current -= 1;
        if (dragCounterRef.current <= 0) {
          dragCounterRef.current = 0;
          setIsDragging(false);
        }
      }
    };

    const handleDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDragging(false);

      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        openDroppedFiles(e.dataTransfer.files);
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [openDroppedFiles]);

  return {isDragging};
}
