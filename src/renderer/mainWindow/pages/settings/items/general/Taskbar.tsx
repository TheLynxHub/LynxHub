import {Description, Key, Label, ListBox, Select} from '@heroui/react';
import {TaskbarStatus} from '@lynx_common/types/ipc';
import {isLinux, isMac} from '@lynx_common/utils';
import applicationIpc from '@lynx_shared/ipc/application';
import storageIpc from '@lynx_shared/ipc/storage';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback, useEffect, useState} from 'react';

import SettingsFilterItem from '../../SettingsFilterItem';
import SettingsSearchHighlight from '../../SettingsSearchHighlight';

/**
 * Component to configure how the app integrates with the OS taskbar, dock, and system tray.
 */
export default function Taskbar() {
  const {t, direction} = useTranslation();
  const [selectedKey, setSelectedKey] = useState<TaskbarStatus>('taskbar-tray');

  const onChange = useCallback((key: Key | null) => {
    if (!key || typeof key === 'number') return;

    const value = key as TaskbarStatus;
    applicationIpc.send.setTaskBarStatus(value);
    setSelectedKey(value);
  }, []);

  useEffect(() => {
    storageIpc.get('app').then(result => {
      setSelectedKey(result.taskbarStatus);
    });
  }, []);

  const labelText = isMac
    ? t('settings.general.dockOptions', 'Dock Options')
    : t('settings.general.taskbarTitle', 'Taskbar & Tray');
  const descriptionText = isMac
    ? t('settings.general.dockDesc', 'Select how the app should appear in the dock and system tray.')
    : t('settings.general.taskbarDesc', 'Control visibility in the Windows taskbar and system tray.');

  return (
    <SettingsFilterItem
      searchTexts={[
        labelText,
        descriptionText,
        'taskbar',
        'dock',
        'tray',
        'system tray',
        'minimize to tray',
        'dock options',
        'taskbar options',
        'tray icon',
      ]}>
      <Select value={selectedKey} onChange={onChange}>
        <Label>
          <SettingsSearchHighlight text={labelText} />
        </Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Description>
          <SettingsSearchHighlight text={descriptionText} />
        </Description>
        <Select.Popover>
          <ListBox dir={direction}>
            <ListBox.Item
              textValue={
                isMac
                  ? t('settings.general.dockBoth', 'Dock & Tray')
                  : t('settings.general.taskbarBoth', 'Taskbar & Tray')
              }
              id="taskbar-tray">
              <ListBox.ItemIndicator />
              <Label>
                <SettingsSearchHighlight
                  text={
                    isMac
                      ? t('settings.general.dockBoth', 'Dock & Tray')
                      : t('settings.general.taskbarBoth', 'Taskbar & Tray')
                  }
                />
              </Label>
            </ListBox.Item>
            <ListBox.Item
              textValue={
                isMac
                  ? t('settings.general.dockDock', 'Dock Only')
                  : t('settings.general.taskbarTaskbar', 'Taskbar Only')
              }
              id="taskbar">
              <ListBox.ItemIndicator />
              <Label>
                <SettingsSearchHighlight
                  text={
                    isMac
                      ? t('settings.general.dockDock', 'Dock Only')
                      : t('settings.general.taskbarTaskbar', 'Taskbar Only')
                  }
                />
              </Label>
            </ListBox.Item>
            {!isLinux && (
              <ListBox.Item id="tray" textValue={t('settings.general.taskbarTray', 'Tray Only')}>
                <ListBox.ItemIndicator />
                <Label>
                  <SettingsSearchHighlight text={t('settings.general.taskbarTray', 'Tray Only')} />
                </Label>
              </ListBox.Item>
            )}
            <ListBox.Item
              textValue={
                isMac
                  ? t('settings.general.dockMinimized', 'Dock when focused, Tray when minimized')
                  : t('settings.general.taskbarMinimized', 'Taskbar when focused, Tray when minimized')
              }
              id="tray-minimized">
              <ListBox.ItemIndicator />
              <div className="flex flex-col">
                <Label>
                  <SettingsSearchHighlight
                    text={
                      isMac
                        ? t('settings.general.dockMinimized', 'Dock when focused, Tray when minimized')
                        : t('settings.general.taskbarMinimized', 'Taskbar when focused, Tray when minimized')
                    }
                  />
                </Label>
                <Description>
                  <SettingsSearchHighlight
                    text={
                      isMac
                        ? t(
                            'settings.general.dockMinimizedDesc',
                            'Show in the dock when focused, move to tray when minimized.',
                          )
                        : t(
                            'settings.general.taskbarMinimizedDesc',
                            'Show in the taskbar when focused, move to tray when minimized.',
                          )
                    }
                  />
                </Description>
              </div>
            </ListBox.Item>
          </ListBox>
        </Select.Popover>
      </Select>
    </SettingsFilterItem>
  );
}
