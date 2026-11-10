import {Checkbox, Description, Key, Label, ListBox, Select} from '@heroui/react';
import {sessionActions, useSessionState} from '@lynx/redux/reducers/session';
import {AppDispatch} from '@lynx/redux/store';
import {Terminal_Icon} from '@lynx_assets/icons';
import {SessionRestoreMode, StartupBehavior} from '@lynx_common/types';
import {useTranslation} from '@lynx_shared/localization';
import {
  DangerCircleIcon,
  GlobalIcon,
  HistoryIcon,
  Home2Icon,
  PinIcon,
  RefreshIcon,
  RestartIcon,
  Widget2Icon,
} from '@solar-icons/react/bold-duotone';
import {memo, useCallback} from 'react';
import {useDispatch} from 'react-redux';

import SettingsFilterItem from '../../SettingsFilterItem';
import SettingsSearchHighlight from '../../SettingsSearchHighlight';

/**
 * Settings configuration for session persistence, crash recovery, and granular tab restoration.
 */
const SessionRestore = memo(() => {
  const {t, direction} = useTranslation();
  const config = useSessionState('config');
  const dispatch = useDispatch<AppDispatch>();

  const handleStartupBehaviorChange = useCallback(
    (key: Key | null) => {
      if (!key || typeof key === 'number') return;
      const behavior = key as StartupBehavior;
      dispatch(sessionActions.updateConfig({startupBehavior: behavior}));
    },
    [dispatch],
  );

  const handleCrashModeChange = useCallback(
    (key: Key | null) => {
      if (!key || typeof key === 'number') return;
      const mode = key as SessionRestoreMode;
      dispatch(sessionActions.updateConfig({restoreOnCrash: mode}));
    },
    [dispatch],
  );

  const handleToggle = useCallback(
    (field: keyof typeof config, value: boolean) => {
      dispatch(sessionActions.updateConfig({[field]: value}));
    },
    [dispatch],
  );

  const startupLabel = t('settings.startup.session.onStartup', 'On Startup');
  const startupDesc = t('settings.startup.session.onStartupDesc', 'Choose what to display when opening LynxHub.');

  const crashLabel = t('settings.startup.session.crashRecovery', 'Crash Recovery');
  const crashDesc = t(
    'settings.startup.session.crashRecoveryDesc',
    'Configure how LynxHub handles restoring tabs after an unexpected shutdown or crash.',
  );

  const openHomeLabel = t('settings.startup.session.openHomePage', 'Open Home Page');
  const openHomeDesc = t(
    'settings.startup.session.openHomePageDesc',
    'Start fresh on the Home page every time LynxHub opens.',
  );
  const resumePageLabel = t('settings.startup.session.resumeLastPage', 'Resume Last Active Page');
  const resumePageDesc = t(
    'settings.startup.session.resumeLastPageDesc',
    'Reopen the single internal page that was open when closing.',
  );
  const restoreSessionLabel = t(
    'settings.startup.session.restorePreviousSession',
    'Restore Previous Session (Remember All Tabs)',
  );
  const restoreSessionDesc = t(
    'settings.startup.session.restorePreviousSessionDesc',
    'Automatically restore all open tabs, sessions, and workspaces on startup.',
  );

  const askRestoreLabel = t('settings.startup.session.askToRestore', 'Ask to Restore (Recommended)');
  const askRestoreDesc = t(
    'settings.startup.session.askToRestoreDesc',
    'Display a restore banner when LynxHub starts after an unexpected exit.',
  );
  const alwaysRestoreLabel = t('settings.startup.session.alwaysRestore', 'Always Restore Automatically');
  const alwaysRestoreDesc = t(
    'settings.startup.session.alwaysRestoreDesc',
    'Immediately reopen all previously active tabs after a crash without asking.',
  );
  const neverRestoreLabel = t('settings.startup.session.neverRestore', 'Never Restore');
  const neverRestoreDesc = t(
    'settings.startup.session.neverRestoreDesc',
    'Discard crashed session data and always start fresh.',
  );

  const tabTypesTitle = t('settings.startup.session.tabTypesTitle', 'Tab Types to Remember & Restore');
  const tabTypesDesc = t(
    'settings.startup.session.tabTypesDesc',
    'Customize which types of tabs and sessions LynxHub should remember and restore.',
  );
  const browserTabsLabel = t('settings.startup.session.browserTabs', 'Standalone Browser Tabs');
  const aiTabsLabel = t('settings.startup.session.aiTabs', 'AI Cards & Workspaces');
  const terminalTabsLabel = t('settings.startup.session.terminalTabs', 'Standalone Terminal Tabs');
  const internalPagesLabel = t('settings.startup.session.internalPages', 'Internal App Pages');
  const onlyPinnedLabel = t('settings.startup.session.onlyPinned', 'Only Restore Pinned Tabs on Startup');

  const checkboxContentClass =
    'flex items-center gap-x-2 text-sm text-foreground py-2 px-3 ' +
    'rounded-xl hover:bg-surface-tertiary transition-colors';

  return (
    <div className="flex flex-col gap-y-4 w-full">
      {/* Startup Behavior Selection */}
      <SettingsFilterItem
        searchTexts={[
          startupLabel,
          startupDesc,
          openHomeLabel,
          resumePageLabel,
          restoreSessionLabel,
          'restore session',
          'resume last page',
          'home page',
          'open tabs',
          'remember tabs',
          'open home page',
          'resume last active page',
          'restore previous session',
          'on startup',
        ]}>
        <Select value={config.startupBehavior} onChange={handleStartupBehaviorChange}>
          <Label>
            <SettingsSearchHighlight text={startupLabel} />
          </Label>
          <Select.Trigger>
            <Select.Value className="flex flex-row items-center gap-x-2" />
            <Select.Indicator />
          </Select.Trigger>
          <Description>
            <SettingsSearchHighlight text={startupDesc} />
          </Description>
          <Select.Popover>
            <ListBox dir={direction}>
              <ListBox.Item id="home" textValue={openHomeLabel}>
                <ListBox.ItemIndicator />
                <Home2Icon className="size-4 text-accent" />
                <div className="flex flex-col">
                  <Label>
                    <SettingsSearchHighlight text={openHomeLabel} />
                  </Label>
                  <Description>
                    <SettingsSearchHighlight text={openHomeDesc} />
                  </Description>
                </div>
              </ListBox.Item>

              <ListBox.Item id="last_page" textValue={resumePageLabel}>
                <ListBox.ItemIndicator />
                <HistoryIcon className="size-4 text-LynxPurple" />
                <div className="flex flex-col">
                  <Label>
                    <SettingsSearchHighlight text={resumePageLabel} />
                  </Label>
                  <Description>
                    <SettingsSearchHighlight text={resumePageDesc} />
                  </Description>
                </div>
              </ListBox.Item>

              <ListBox.Item id="restore_session" textValue={restoreSessionLabel}>
                <ListBox.ItemIndicator />
                <RestartIcon className="size-4 text-success" />
                <div className="flex flex-col">
                  <Label>
                    <SettingsSearchHighlight text={restoreSessionLabel} />
                  </Label>
                  <Description>
                    <SettingsSearchHighlight text={restoreSessionDesc} />
                  </Description>
                </div>
              </ListBox.Item>
            </ListBox>
          </Select.Popover>
        </Select>
      </SettingsFilterItem>

      {/* Crash Recovery Setting */}
      <SettingsFilterItem
        searchTexts={[
          crashLabel,
          crashDesc,
          askRestoreLabel,
          alwaysRestoreLabel,
          neverRestoreLabel,
          'crash recovery',
          'restore on crash',
          'unexpected exit',
          'restore tabs',
          'ask to restore',
          'always restore automatically',
          'never restore',
        ]}>
        <Select value={config.restoreOnCrash} onChange={handleCrashModeChange}>
          <Label>
            <SettingsSearchHighlight text={crashLabel} />
          </Label>
          <Select.Trigger>
            <Select.Value className="flex flex-row items-center gap-x-2" />
            <Select.Indicator />
          </Select.Trigger>
          <Description>
            <SettingsSearchHighlight text={crashDesc} />
          </Description>
          <Select.Popover>
            <ListBox dir={direction}>
              <ListBox.Item id="ask" textValue={askRestoreLabel}>
                <ListBox.ItemIndicator />
                <RefreshIcon className="size-4 text-warning" />
                <div className="flex flex-col">
                  <Label>
                    <SettingsSearchHighlight text={askRestoreLabel} />
                  </Label>
                  <Description>
                    <SettingsSearchHighlight text={askRestoreDesc} />
                  </Description>
                </div>
              </ListBox.Item>

              <ListBox.Item id="always" textValue={alwaysRestoreLabel}>
                <ListBox.ItemIndicator />
                <RestartIcon className="size-4 text-success" />
                <div className="flex flex-col">
                  <Label>
                    <SettingsSearchHighlight text={alwaysRestoreLabel} />
                  </Label>
                  <Description>
                    <SettingsSearchHighlight text={alwaysRestoreDesc} />
                  </Description>
                </div>
              </ListBox.Item>

              <ListBox.Item id="never" textValue={neverRestoreLabel}>
                <ListBox.ItemIndicator />
                <DangerCircleIcon className="size-4 text-danger" />
                <div className="flex flex-col">
                  <Label>
                    <SettingsSearchHighlight text={neverRestoreLabel} />
                  </Label>
                  <Description>
                    <SettingsSearchHighlight text={neverRestoreDesc} />
                  </Description>
                </div>
              </ListBox.Item>
            </ListBox>
          </Select.Popover>
        </Select>
      </SettingsFilterItem>

      {/* Granular Restoration Filters */}
      <SettingsFilterItem
        searchTexts={[
          tabTypesTitle,
          tabTypesDesc,
          browserTabsLabel,
          aiTabsLabel,
          terminalTabsLabel,
          internalPagesLabel,
          onlyPinnedLabel,
          'browser tabs',
          'terminal tabs',
          'ai cards',
          'workspaces',
          'pinned tabs',
          'static pages',
          'internal app pages',
          'standalone browser tabs',
          'standalone terminal tabs',
          'only restore pinned tabs',
        ]}>
        <div className="flex flex-col gap-y-3 pt-1">
          <div className="flex flex-col gap-y-0.5">
            <Label className="text-sm font-medium text-foreground">
              <SettingsSearchHighlight text={tabTypesTitle} />
            </Label>
            <Description className="text-xs text-foreground/60">
              <SettingsSearchHighlight text={tabTypesDesc} />
            </Description>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <Checkbox
              isSelected={config.restoreBrowserTabs}
              onChange={(isSelected: boolean) => handleToggle('restoreBrowserTabs', isSelected)}>
              <Checkbox.Content className={checkboxContentClass}>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <div className="flex items-center gap-x-2 min-w-0">
                  <GlobalIcon className="size-4 text-accent shrink-0" />
                  <span className="truncate">
                    <SettingsSearchHighlight text={browserTabsLabel} />
                  </span>
                </div>
              </Checkbox.Content>
            </Checkbox>

            <Checkbox
              isSelected={config.restoreAiCardTabs}
              onChange={(isSelected: boolean) => handleToggle('restoreAiCardTabs', isSelected)}>
              <Checkbox.Content className={checkboxContentClass}>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <div className="flex items-center gap-x-2 min-w-0">
                  <Widget2Icon className="size-4 text-LynxPurple shrink-0" />
                  <span className="truncate">
                    <SettingsSearchHighlight text={aiTabsLabel} />
                  </span>
                </div>
              </Checkbox.Content>
            </Checkbox>

            <Checkbox
              isSelected={config.restoreTerminalTabs}
              onChange={(isSelected: boolean) => handleToggle('restoreTerminalTabs', isSelected)}>
              <Checkbox.Content className={checkboxContentClass}>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <div className="flex items-center gap-x-2 min-w-0">
                  <Terminal_Icon className="size-4 text-warning shrink-0" />
                  <span className="truncate">
                    <SettingsSearchHighlight text={terminalTabsLabel} />
                  </span>
                </div>
              </Checkbox.Content>
            </Checkbox>

            <Checkbox
              isSelected={config.restoreStaticPages}
              onChange={(isSelected: boolean) => handleToggle('restoreStaticPages', isSelected)}>
              <Checkbox.Content className={checkboxContentClass}>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <div className="flex items-center gap-x-2 min-w-0">
                  <Home2Icon className="size-4 text-success shrink-0" />
                  <span className="truncate">
                    <SettingsSearchHighlight text={internalPagesLabel} />
                  </span>
                </div>
              </Checkbox.Content>
            </Checkbox>

            <div className="sm:col-span-2">
              <Checkbox
                isSelected={config.restorePinnedTabsOnly}
                onChange={(isSelected: boolean) => handleToggle('restorePinnedTabsOnly', isSelected)}>
                <Checkbox.Content className={checkboxContentClass}>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                  <div className="flex items-center gap-x-2 min-w-0">
                    <PinIcon className="size-4 text-warning shrink-0" />
                    <span className="truncate">
                      <SettingsSearchHighlight text={onlyPinnedLabel} />
                    </span>
                  </div>
                </Checkbox.Content>
              </Checkbox>
            </div>
          </div>
        </div>
      </SettingsFilterItem>
    </div>
  );
});

export default SessionRestore;
