import {Button} from '@heroui/react';
import applicationIpc from '@lynx_shared/ipc/application';
import {useTranslation} from '@lynx_shared/localization';
import {CheckCircleIcon, ShieldCrossIcon} from '@solar-icons/react/bold-duotone';
import {useCallback} from 'react';
import {useDispatch} from 'react-redux';

import {topToast} from '../../../layouts/ToastProviders';
import {settingsActions} from '../../../redux/reducers/settings';
import {AppDispatch} from '../../../redux/store';
import EmptyStateCard from '../../EmptyStateCard';

type Props = {errMsg?: string; success: boolean; tryAgain: () => void; cancel: () => void; onClose: () => void};

/** Install download app update */
export default function Downloaded({errMsg, success, tryAgain, cancel, onClose}: Props) {
  const {t} = useTranslation();
  const dispatch = useDispatch<AppDispatch>();

  const installLater = useCallback(() => {
    dispatch(settingsActions.setSettingsState({key: 'updateAvailable', value: false}));
    topToast.info(t('app.update.updateWhenClosed', 'App will be updated when closed.'));
    onClose();
  }, [onClose, t, dispatch]);

  const install = useCallback(() => {
    applicationIpc.send.updateInstall();
    onClose();
  }, [onClose]);

  return (
    <div className="flex w-full flex-col items-center justify-center gap-4 py-4 mt-2 text-center">
      {success ? (
        <EmptyStateCard
          description={t(
            'app.update.downloadSuccessDesc',
            'The update will be installed when you restart the application.',
          )}
          action={
            <div className="flex gap-4 mt-2">
              <Button variant="secondary" onPress={installLater}>
                {t('common.restartLater', 'Restart Later')}
              </Button>
              <Button onPress={install}>{t('common.restartNow', 'Restart Now')}</Button>
            </div>
          }
          className="w-90"
          variant="secondary"
          icon={<CheckCircleIcon className="size-18 text-success" />}
          title={t('app.update.downloadSuccessTitle', 'Update Successfully Downloaded')}
        />
      ) : (
        <EmptyStateCard
          action={
            <div className="flex gap-4 mt-2">
              <Button onPress={cancel} variant="danger-soft">
                {t('common.cancel', 'Cancel')}
              </Button>
              <Button onPress={tryAgain}>{t('app.update.tryAgain', 'Try Again')}</Button>
            </div>
          }
          className="w-90"
          variant="secondary"
          icon={<ShieldCrossIcon className="size-18 text-danger" />}
          title={t('app.update.downloadFailedTitle', 'Download Failed')}
          description={errMsg || t('common.unknownError', 'An unknown error occurred.')}
        />
      )}
    </div>
  );
}
