import {Button, Card} from '@heroui/react';
import SettingsSection from '@lynx/components/SettingsSection';
import {modalActions} from '@lynx/redux/reducers/modals';
import {useSettingsState} from '@lynx/redux/reducers/settings';
import {AppDispatch} from '@lynx/redux/store';
import {APP_BUILD_NUMBER, APP_VERSION} from '@lynx_common/consts';
import staticsIpc from '@lynx_shared/ipc/statics';
import {useTranslation} from '@lynx_shared/localization';
import {
  CalendarDateIcon,
  CodeSquareIcon,
  DownloadIcon,
  TagIcon,
  VerifiedCheckIcon,
} from '@solar-icons/react/bold-duotone';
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

  const stats = [
    {
      label: t('dashboard.updateVersion', 'Version:').replace(/:$/, ''),
      value: statusPublic.version,
      icon: <TagIcon className="size-4 text-accent" />,
      iconBg: 'bg-accent/10',
    },
    {
      label: t('dashboard.updateBuild', 'Build:').replace(/:$/, ''),
      value: statusPublic.build,
      icon: <CodeSquareIcon className="size-4 text-accent" />,
      iconBg: 'bg-accent/10',
    },
    {
      label: t('dashboard.updateDate', 'Date:').replace(/:$/, ''),
      value: statusPublic.date,
      icon: <CalendarDateIcon className="size-4 text-accent" />,
      iconBg: 'bg-accent/10',
    },
  ];

  return (
    <SettingsSection
      id={DashboardUpdateId}
      title={t('dashboard.updates', 'Updates')}
      icon={<DownloadIcon className="size-5" />}
      itemsCenter>
      <div className="w-full max-w-4xl mx-auto">
        <Card className={`border ${appUpdateAvailable ? 'border-warning/40' : 'border-success/30'}`}>
          <Card.Header className="flex flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                  appUpdateAvailable ? 'bg-warning/10 text-warning' : 'bg-success/10 text-success'
                }`}>
                {appUpdateAvailable ? <DownloadIcon className="size-5" /> : <VerifiedCheckIcon className="size-5" />}
              </div>
              <div className="flex flex-col text-start">
                <span className={`font-semibold text-base ${appUpdateAvailable ? 'text-warning' : 'text-success'}`}>
                  {appUpdateAvailable
                    ? t('common.updateAvailable', 'Update available')
                    : t('dashboard.latest', 'Latest')}
                </span>
                {appUpdateAvailable && (
                  <span className="text-xs text-muted font-JetBrainsMono">
                    v{APP_VERSION} · #{APP_BUILD_NUMBER}
                  </span>
                )}
              </div>
            </div>

            {appUpdateAvailable && (
              <Button size="sm" variant="primary" className="shrink-0" onPress={openUpdate}>
                {t('dashboard.update', 'Update')}
              </Button>
            )}
          </Card.Header>

          <Card.Content>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {stats.map(item => (
                <div
                  className={
                    'flex items-center gap-3 rounded-xl border border-default/30 bg-surface-secondary/60 px-3.5 py-3'
                  }
                  key={item.label}>
                  <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${item.iconBg}`}>
                    {item.icon}
                  </div>
                  <div className="flex flex-col min-w-0 text-start">
                    <span className="text-xs text-muted">{item.label}</span>
                    <span className="text-sm font-semibold font-JetBrainsMono truncate">{item.value}</span>
                  </div>
                </div>
              ))}
            </div>
          </Card.Content>
        </Card>
      </div>
    </SettingsSection>
  );
});

DashboardUpdate.displayName = 'DashboardUpdate';

export default DashboardUpdate;
