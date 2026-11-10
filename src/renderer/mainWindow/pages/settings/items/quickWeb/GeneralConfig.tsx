import {Button, Card, Chip, Kbd, Radio, RadioGroup, Surface, Switch, Tooltip} from '@heroui/react';
import LynxSwitch from '@lynx/components/LynxSwitch';
import type {LynxHotkey} from '@lynx_common/types/ipc';
import type {QuickWebStorage} from '@lynx_common/types/storage';
import quickWebIpc from '@lynx_shared/ipc/quickWeb';
import {useTranslation} from '@lynx_shared/localization';
import {PlayIcon} from '@solar-icons/react/bold';
import {EarthIcon, KeyboardIcon, RefreshIcon, ShieldCheckIcon} from '@solar-icons/react/bold-duotone';
import {KeyboardEvent, useCallback, useMemo, useRef, useState} from 'react';

import SettingsFilterItem from '../../SettingsFilterItem';
import SettingsSearchHighlight from '../../SettingsSearchHighlight';

type Props = {
  config: QuickWebStorage;
  onUpdateConfig: (updates: Partial<QuickWebStorage>) => void;
};

const isModifierKey = (key: string): boolean => {
  return ['control', 'shift', 'alt', 'meta', 'os'].includes(key.toLowerCase());
};

const getHotkeyLabels = (hotkey?: LynxHotkey): string[] => {
  if (!hotkey) return ['Alt', 'W'];
  const labels: string[] = [];
  if (hotkey.meta) labels.push('Win');
  if (hotkey.control) labels.push('Ctrl');
  if (hotkey.alt) labels.push('Alt');
  if (hotkey.shift) labels.push('Shift');
  if (hotkey.key) labels.push(hotkey.key.toUpperCase());
  return labels.length > 0 ? labels : ['None'];
};

export default function GeneralConfig({config, onUpdateConfig}: Props) {
  const {t} = useTranslation();
  const [isRecording, setIsRecording] = useState(false);
  const hiddenInputRef = useRef<HTMLInputElement>(null);

  const isEnabled = config.enabled;
  const hotkeyLabels = useMemo(() => getHotkeyLabels(config.globalHotkey), [config.globalHotkey]);

  const isDefaultHotkey = useMemo(() => {
    const hk = config.globalHotkey;
    return hk && hk.alt && !hk.control && !hk.shift && !hk.meta && hk.key?.toLowerCase() === 'w';
  }, [config.globalHotkey]);

  const handleStartRecord = () => {
    if (!isEnabled) return;
    setIsRecording(true);
    setTimeout(() => {
      hiddenInputRef.current?.focus();
    }, 50);
  };

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      event.preventDefault();
      const {key, ctrlKey, shiftKey, altKey, metaKey} = event;
      const lowerKey = key.toLowerCase();

      if (lowerKey === 'escape') {
        setIsRecording(false);
        hiddenInputRef.current?.blur();
        return;
      }

      if (isModifierKey(lowerKey)) {
        return;
      }

      const newHotkey: LynxHotkey = {
        name: 'quickWeb',
        key: lowerKey,
        control: ctrlKey,
        shift: shiftKey,
        alt: altKey,
        meta: metaKey,
      };

      onUpdateConfig({globalHotkey: newHotkey});
      setIsRecording(false);
      hiddenInputRef.current?.blur();
    },
    [onUpdateConfig],
  );

  const handleResetHotkey = () => {
    const defaultHotkey: LynxHotkey = {
      name: 'quickWeb',
      key: 'w',
      alt: true,
      control: false,
      shift: false,
      meta: false,
    };
    onUpdateConfig({globalHotkey: defaultHotkey});
  };

  const title = t('settings.quickWeb.title', 'Quick Web Floating Window');
  const description = t(
    'settings.quickWeb.floatingDesc',
    'Instant floating browser window accessible from anywhere via global shortcut',
  );

  return (
    <div className="flex flex-col gap-y-4">
      {/* Master Activation Toggle */}
      <SettingsFilterItem
        searchTexts={[
          'Enable Quick Web',
          'Activate the floating quick-access browser window',
          'quick web',
          'floating window',
          'master switch',
          'toggle quick web',
        ]}>
        <LynxSwitch
          description={t(
            'settings.quickWeb.enabledDesc',
            'Activate the floating quick-access browser window, desktop global shortcut, and background preloading.',
          )}
          enabled={isEnabled}
          onEnabledChange={val => onUpdateConfig({enabled: val})}
          title={t('settings.quickWeb.enabled', 'Enable Quick Web')}
        />
      </SettingsFilterItem>

      {/* Main Activation & Hotkey Card */}
      <SettingsFilterItem
        searchTexts={[
          title,
          description,
          'Global OS Shortcut',
          'hotkey',
          'shortcut',
          'alt+w',
          'record shortcut',
          'toggle window',
          'quick web floating window',
        ]}>
        <Card className={!isEnabled ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <Card.Header className="flex flex-row items-center justify-between gap-4">
            <div className="flex flex-col gap-y-0.5">
              <Card.Title>
                <SettingsSearchHighlight text={title} />
              </Card.Title>
              <Card.Description>
                <SettingsSearchHighlight text={description} />
              </Card.Description>
            </div>

            <Button
              size="sm"
              variant="secondary"
              isDisabled={!isEnabled}
              onPress={() => quickWebIpc.send.toggleWindow()}>
              <PlayIcon className="size-3.5 text-accent-foreground" />
              {t('settings.quickWeb.toggleWindow', 'Toggle Window')}
            </Button>
          </Card.Header>

          <Card.Content className="flex flex-col gap-y-3">
            {/* Global Hotkey Configuration Surface */}
            <Surface
              className={
                'p-3.5 rounded-2xl border border-border/70 flex flex-col ' +
                'sm:flex-row sm:items-center justify-between gap-3'
              }
              variant="secondary">
              <div className="flex items-center gap-x-3">
                <div
                  className={
                    'size-9 rounded-xl bg-accent/10 border border-accent/20 ' +
                    'flex items-center justify-center shrink-0'
                  }>
                  <KeyboardIcon className="size-5 text-accent-foreground" />
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-semibold">
                    <SettingsSearchHighlight text={t('settings.quickWeb.hotkey', 'Global OS Shortcut')} />
                  </span>
                  <span className="text-xs text-muted">
                    <SettingsSearchHighlight
                      text={t(
                        'settings.quickWeb.hotkeyDesc',
                        'Open or toggle the floating window from anywhere across your desktop.',
                      )}
                    />
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-x-2 shrink-0 self-end sm:self-auto">
                <input
                  type="text"
                  tabIndex={-1}
                  className="sr-only"
                  ref={hiddenInputRef}
                  disabled={!isEnabled}
                  onKeyDown={handleKeyDown}
                  onBlur={() => setIsRecording(false)}
                />

                <Tooltip delay={300}>
                  <button
                    className={[
                      'flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs transition-all',
                      !isEnabled
                        ? 'border-border bg-surface-secondary/40 text-muted opacity-50 cursor-not-allowed'
                        : isRecording
                          ? 'border-accent bg-accent/15 text-accent ring-2 ring-accent/30 animate-pulse cursor-pointer'
                          : 'border-border bg-surface hover:border-accent/40 ' +
                            'hover:bg-surface-secondary/60 cursor-pointer',
                    ].join(' ')}
                    type="button"
                    disabled={!isEnabled}
                    onClick={isEnabled ? handleStartRecord : undefined}>
                    {isRecording ? (
                      <span className="font-medium">
                        {t('settings.quickWeb.pressKeyCombination', 'Press key combination... (Esc to cancel)')}
                      </span>
                    ) : (
                      <>
                        <div className="flex items-center gap-1">
                          {hotkeyLabels.map(key => (
                            <Kbd
                              key={key}
                              className="text-[11px] font-JetBrainsMono font-semibold px-1.5 py-0.5 shrink-0">
                              {key}
                            </Kbd>
                          ))}
                        </div>
                        {isEnabled && (
                          <span className="text-[10px] text-muted ml-1">
                            {t('settings.quickWeb.clickToChange', '(Click to change)')}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                  <Tooltip.Content>
                    {isEnabled
                      ? t('settings.quickWeb.recordTooltip', 'Click to record a new keyboard shortcut')
                      : t('settings.quickWeb.disabledTooltip', 'Quick Web is disabled')}
                  </Tooltip.Content>
                </Tooltip>

                {!isDefaultHotkey && (
                  <Tooltip delay={300}>
                    <Button
                      size="sm"
                      variant="ghost"
                      isDisabled={!isEnabled}
                      onPress={handleResetHotkey}
                      aria-label={t('settings.quickWeb.resetHotkey', 'Reset shortcut to Alt + W')}
                      isIconOnly>
                      <RefreshIcon className="size-4" />
                    </Button>
                    <Tooltip.Content>{t('settings.quickWeb.resetHotkey', 'Reset shortcut to Alt + W')}</Tooltip.Content>
                  </Tooltip>
                )}

                <Tooltip delay={300}>
                  <Switch
                    size="sm"
                    isDisabled={!isEnabled}
                    isSelected={config.globalHotkeyEnabled}
                    onChange={val => onUpdateConfig({globalHotkeyEnabled: val})}
                    aria-label={t('settings.quickWeb.hotkey', 'Global Shortcut')}>
                    <Switch.Content>
                      <Switch.Control>
                        <Switch.Thumb />
                      </Switch.Control>
                    </Switch.Content>
                  </Switch>
                  <Tooltip.Content>
                    {!isEnabled
                      ? t('settings.quickWeb.disabledTooltip', 'Quick Web is completely disabled')
                      : config.globalHotkeyEnabled
                        ? t('settings.quickWeb.hotkeyActive', 'Global shortcut is active')
                        : t('settings.quickWeb.hotkeyDisabled', 'Global shortcut is disabled')}
                  </Tooltip.Content>
                </Tooltip>
              </div>
            </Surface>
          </Card.Content>
        </Card>
      </SettingsFilterItem>

      {/* Window Behavior & Session Settings */}
      <SettingsFilterItem
        searchTexts={[
          'Window Behavior & Session Isolation',
          'Browser Session & Storage Profile',
          'Shared Session',
          'Isolated Session',
          'cookies',
          'sandbox',
          'logins',
          'Keep in Background',
          'Zero-Latency Reopen',
          'preload',
          'Hide on Focus Lost',
          'Auto-Dismiss',
          'Always on Top',
          'Pin Window',
          'stay on top',
          'overlay',
        ]}>
        <Card className={!isEnabled ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <Card.Header>
            <div className="flex flex-col gap-y-0.5">
              <Card.Title>
                <SettingsSearchHighlight text={t('settings.quickWeb.general', 'Window Behavior & Session Isolation')} />
              </Card.Title>
              <Card.Description>
                <SettingsSearchHighlight
                  text={t(
                    'settings.quickWeb.behaviorDesc',
                    'Configure browser profile sharing, background persistence, and window focus rules',
                  )}
                />
              </Card.Description>
            </div>
          </Card.Header>

          <Card.Content className="flex flex-col gap-y-4">
            {/* Session Type Selector */}
            <div className="flex flex-col gap-y-2">
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-foreground">
                  <SettingsSearchHighlight
                    text={t('settings.quickWeb.sessionMode', 'Browser Session & Storage Profile')}
                  />
                </span>
                <span className="text-xs text-muted">
                  <SettingsSearchHighlight
                    text={t(
                      'settings.quickWeb.sessionModeDesc',
                      "Choose whether Quick Web shares logins, cookies, and cache with LynxHub's browser " +
                        'or runs isolated.',
                    )}
                  />
                </span>
              </div>

              <RadioGroup
                variant="secondary"
                isDisabled={!isEnabled}
                value={config.sessionType || 'default'}
                onChange={val => isEnabled && onUpdateConfig({sessionType: val as 'default' | 'isolated'})}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1">
                  {/* Shared Session Card */}
                  <Surface
                    className={`p-3 rounded-2xl border transition-colors flex items-start gap-3 ${
                      !isEnabled
                        ? 'border-border opacity-60 cursor-not-allowed'
                        : config.sessionType !== 'isolated'
                          ? 'border-accent/50 bg-accent/5 shadow-xs cursor-pointer'
                          : 'border-border hover:border-border-secondary cursor-pointer'
                    }`}
                    onClick={() => isEnabled && onUpdateConfig({sessionType: 'default'})}
                    variant={config.sessionType === 'isolated' ? 'default' : 'secondary'}>
                    <Radio value="default" className="mt-0.5 pointer-events-none">
                      <Radio.Content>
                        <Radio.Control>
                          <Radio.Indicator />
                        </Radio.Control>
                      </Radio.Content>
                    </Radio>
                    <div className="flex flex-col gap-y-1">
                      <div className="flex items-center gap-x-2">
                        <EarthIcon className="size-4 text-accent-foreground" />
                        <span className="text-xs font-semibold">
                          <SettingsSearchHighlight text={t('settings.quickWeb.sharedSession', 'Shared Session')} />
                        </span>
                        <Chip size="sm" variant="soft" color="accent" className="text-[10px] h-4 px-1.5 font-medium">
                          {t('settings.quickWeb.recommended', 'Recommended')}
                        </Chip>
                      </div>
                      <span className="text-[11px] text-muted leading-tight">
                        <SettingsSearchHighlight
                          text={t(
                            'settings.quickWeb.sharedSessionDesc',
                            "Shares cookies, logins, and storage with LynxHub's main browser.",
                          )}
                        />
                      </span>
                    </div>
                  </Surface>

                  {/* Isolated Session Card */}
                  <Surface
                    className={`p-3 rounded-2xl border transition-colors flex items-start gap-3 ${
                      !isEnabled
                        ? 'border-border opacity-60 cursor-not-allowed'
                        : config.sessionType === 'isolated'
                          ? 'border-accent/50 bg-accent/5 shadow-xs cursor-pointer'
                          : 'border-border hover:border-border-secondary cursor-pointer'
                    }`}
                    variant={config.sessionType === 'isolated' ? 'secondary' : 'default'}
                    onClick={() => isEnabled && onUpdateConfig({sessionType: 'isolated'})}>
                    <Radio value="isolated" className="mt-0.5 pointer-events-none">
                      <Radio.Content>
                        <Radio.Control>
                          <Radio.Indicator />
                        </Radio.Control>
                      </Radio.Content>
                    </Radio>
                    <div className="flex flex-col gap-y-1">
                      <div className="flex items-center gap-x-2">
                        <ShieldCheckIcon className="size-4 text-accent-foreground" />
                        <span className="text-xs font-semibold">
                          <SettingsSearchHighlight text={t('settings.quickWeb.isolatedSession', 'Isolated Session')} />
                        </span>
                      </div>
                      <span className="text-[11px] text-muted leading-tight">
                        <SettingsSearchHighlight
                          text={t(
                            'settings.quickWeb.isolatedSessionDesc',
                            "Runs with its own sandboxed profile. Cookies and history won't affect LynxHub.",
                          )}
                        />
                      </span>
                    </div>
                  </Surface>
                </div>
              </RadioGroup>
            </div>

            {/* Window Behavior Toggles */}
            <div className="flex flex-col gap-y-2.5 pt-1">
              <LynxSwitch
                description={t(
                  'settings.quickWeb.keepInBackgroundDesc',
                  'Preload Quick Web and keep it hidden in background when closed for instantaneous reopening.',
                )}
                variant="secondary"
                isDisabled={!isEnabled}
                enabled={config.keepAliveOnClose}
                title={t('settings.quickWeb.keepAlive', 'Keep in Background')}
                onEnabledChange={val => onUpdateConfig({keepAliveOnClose: val})}
              />

              <LynxSwitch
                description={t(
                  'settings.quickWeb.hideOnBlurDesc',
                  'Automatically hide the Quick Web floating window whenever clicking outside or switching apps.',
                )}
                variant="secondary"
                isDisabled={!isEnabled}
                enabled={config.hideOnBlur}
                onEnabledChange={val => onUpdateConfig({hideOnBlur: val})}
                title={t('settings.quickWeb.hideOnBlur', 'Hide on Focus Lost')}
              />

              <LynxSwitch
                description={t(
                  'settings.quickWeb.alwaysOnTopDesc',
                  'Keep the Quick Web window floating above all other desktop applications and games.',
                )}
                variant="secondary"
                isDisabled={!isEnabled}
                enabled={config.alwaysOnTop}
                title={t('settings.quickWeb.alwaysOnTop', 'Always on Top')}
                onEnabledChange={val => onUpdateConfig({alwaysOnTop: val})}
              />
            </div>
          </Card.Content>
        </Card>
      </SettingsFilterItem>
    </div>
  );
}
