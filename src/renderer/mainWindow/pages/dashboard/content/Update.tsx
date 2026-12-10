import {Button, Card} from '@heroui/react';
import SettingsSection from '@lynx/components/SettingsSection';
import {modalActions} from '@lynx/redux/reducers/modals';
import {useSettingsState} from '@lynx/redux/reducers/settings';
import {AppDispatch} from '@lynx/redux/store';
import staticsIpc from '@lynx_shared/ipc/statics';
import {useTranslation} from '@lynx_shared/localization';
import {DownloadIcon} from '@solar-icons/react/bold-duotone';
import {memo, useCallback, useEffect, useState} from 'react';
import {useDispatch} from 'react-redux';

export const DashboardUpdateId = 'settings_update_elem';

type UpdateStatus = {version: string; build: number; date: string};

const DashboardUpdate = memo(() => {
  const {t} = useTranslation();

  const appUpdateAvailable = useSettingsState('updateAvailable');
  const [statusPublic, setStatusPublic] = useState<UpdateStatus>({version: '?', build: 0, date: '?'});

  const dispatch = useDispatch<AppDispatch>();

  useEffect(() => {
    let mounted = true;
    async function fetchStatus() {
      const data = await staticsIpc.getReleases();

      if (!mounted) return;

      if (data) {
        setStatusPublic({version: data.currentVersion, build: data.currentBuild, date: data.releaseDate});
      }
    }

    fetchStatus();
    return () => {
      mounted = false;
    };
  }, []);

  const openUpdate = useCallback(() => {
    dispatch(modalActions.openUpdateApp({manual: true}));
  }, [dispatch]);

  return (
    <SettingsSection
      id={DashboardUpdateId}
      title={t('dashboard.updates', 'Updates')}
      icon={<DownloadIcon className="size-5" />}
      itemsCenter>
      <div className="w-full max-w-md mx-auto">
        <Card className="border border-success/50">
          <Card.Header>
            <h3 className="text-success">{t('dashboard.latest', 'Latest')}</h3>
          </Card.Header>

          <Card.Content>
            <div className="flex flex-col gap-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">{t('dashboard.updateVersion', 'Version:')}</span>
                <span>{statusPublic.version}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">{t('dashboard.updateBuild', 'Build:')}</span>
                <span>{statusPublic.build}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">{t('dashboard.updateDate', 'Date:')}</span>
                <span>{statusPublic.date}</span>
              </div>
            </div>
          </Card.Content>
        </Card>

        {appUpdateAvailable && (
          <Button className="mt-4" onPress={openUpdate} fullWidth>
            {t('dashboard.update', 'Update')}
          </Button>
        )}
      </div>
    </SettingsSection>
  );
});

DashboardUpdate.displayName = 'DashboardUpdate';

export default DashboardUpdate;
