import {APP_BUILD_NUMBER, RELEASES_PAGE} from '@lynx_common/consts';
import {AppUpdateInfo, Changelog, UpdateDownloadProgress} from '@lynx_common/types';
import applicationIpc from '@lynx_shared/ipc/application';
import staticsIpc from '@lynx_shared/ipc/statics';
import {t} from '@lynx_shared/localization';
import {isEmpty} from 'lodash-es';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useDispatch} from 'react-redux';

import {topToast} from '../../../layouts/ToastProviders';
import {useCardsState} from '../../../redux/reducers/cards';
import {modalActions, useModalsState} from '../../../redux/reducers/modals';
import {settingsActions, useSettingsState} from '../../../redux/reducers/settings';
import {useTabsState} from '../../../redux/reducers/tabs';
import {AppDispatch} from '../../../redux/store';

export type ReleaseNote = {
  version: string;
  changes: Changelog[];
};

export const useUpdateApp = () => {
  const {isOpen, userDismissed} = useModalsState('updateApp');
  const activeTab = useTabsState('activeTab');
  const runningCard = useCardsState('runningCard');
  const checkCustomUpdate = useSettingsState('checkCustomUpdate');

  const [releaseNotes, setReleaseNotes] = useState<ReleaseNote[]>([]);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | undefined>(undefined);
  const [downloadProgress, setDownloadProgress] = useState<UpdateDownloadProgress>();
  const [downloadState, setDownloadState] = useState<'failed' | 'completed' | 'progress' | undefined>(undefined);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [fetched, setFetched] = useState<boolean>(false);

  const dispatch = useDispatch<AppDispatch>();
  const removeListener = useRef<(() => void) | null>(null);

  const listenProgress = useCallback(() => {
    if (removeListener.current) removeListener.current();
    removeListener.current = applicationIpc.on.updateStatus((type, status) => {
      switch (type) {
        case 'update-available': {
          setDownloadProgress(undefined);
          dispatch(settingsActions.setSettingsState({key: 'updateAvailable', value: true}));
          topToast.info(t('app.update.newUpdateAvailable', 'New Update Available!'));
          const isRunningAI = runningCard.some(card => card.tabId === activeTab);
          if (!isRunningAI && !userDismissed) {
            dispatch(modalActions.openUpdateApp());
          }
          break;
        }

        case 'download-progress': {
          setDownloadState('progress');
          if (status && typeof status !== 'string') setDownloadProgress(status);
          break;
        }
        case 'update-downloaded': {
          setDownloadProgress(undefined);
          setDownloadState('completed');
          break;
        }
        case 'error': {
          setDownloadProgress(undefined);
          setDownloadState('failed');
          if (typeof status === 'string') setErrorMsg(status);
          break;
        }
      }
    });

    return () => removeListener.current?.();
  }, [dispatch, runningCard, activeTab, userDismissed]);

  const onClose = useCallback(() => {
    dispatch(modalActions.closeUpdateApp());
  }, [dispatch]);

  const cancel = useCallback(() => {
    setDownloadState(undefined);
  }, []);

  const startDownload = useCallback(() => {
    listenProgress();
    applicationIpc.send.updateDownload();
    setDownloadProgress(undefined);
    setDownloadState('progress');
  }, [listenProgress]);

  const cancelDownload = useCallback(() => {
    removeListener.current?.();
    applicationIpc.send.updateCancel();
    setDownloadState(undefined);
  }, []);

  const openDownloadPage = useCallback(() => {
    window.open(RELEASES_PAGE);
    dispatch(modalActions.closeUpdateApp());
  }, [dispatch]);

  useEffect(() => {
    return () => {
      removeListener.current?.();
    };
  }, []);

  useEffect(() => {
    listenProgress();

    async function fetchData() {
      const result: ReleaseNote[] = [];

      const data = await staticsIpc.getReleases();

      if (!data) return;

      const latestBuild = data.currentBuild || 0;

      if (latestBuild > APP_BUILD_NUMBER) {
        const version = data.currentVersion || '';
        const build = data.currentBuild || 0;
        const date = data.releaseDate || '';

        setUpdateInfo({currentBuild: build, currentVersion: version, releaseDate: date});

        if (isEmpty(data.changeLog)) return;

        data.changeLog.forEach(change => {
          if (change.build <= APP_BUILD_NUMBER || change.build > latestBuild) return;

          result.push({
            version: change.version,
            changes: change.changes,
          });
        });

        setReleaseNotes(result);
        setFetched(true);
      }
    }

    if (isOpen) {
      fetchData();
    }
  }, [isOpen, listenProgress]);

  const title = useMemo(() => {
    switch (downloadState) {
      case 'failed':
        return t('app.update.downloadUnsuccessful', 'Download Unsuccessful');
      case 'completed':
        return t('app.update.downloadComplete', 'Download Complete');
      case 'progress':
        return t('app.update.downloadInProgress', 'Download in Progress');
      default:
        return t('app.update.updateInformation', 'Update Information');
    }
  }, [downloadState]);

  const autoDownload = checkCustomUpdate || !!window.isPortable;

  return {
    isOpen,
    onClose,
    title,
    downloadState,
    downloadProgress,
    errorMsg,
    fetched,
    updateInfo,
    releaseNotes,
    startDownload,
    cancelDownload,
    cancel,
    openDownloadPage,
    autoDownload,
  };
};
