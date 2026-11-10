import {Button, Card, FieldError, Input, Radio, RadioGroup, Spinner, TextField} from '@heroui/react';
import {topToast} from '@lynx/layouts/ToastProviders';
import downloadManagerIpc from '@lynx_shared/ipc/downloadManager';
import {useTranslation} from '@lynx_shared/localization';
import {MoveToFolderIcon} from '@solar-icons/react/bold-duotone';
import {useCallback, useEffect, useMemo, useState} from 'react';

import SettingsFilterItem from '../../SettingsFilterItem';
import SettingsSearchHighlight from '../../SettingsSearchHighlight';

/**
 * Custom hook encapsulating state and IPC interactions for browser download settings.
 * Includes fetching, modifying behavior, and resolving file paths.
 */
function useDownloadSettings() {
  const {t} = useTranslation();
  const [downloadLocation, setDownloadLocation] = useState<string>('');
  const [downloadBehavior, setDownloadBehavior] = useState<'ask' | 'default'>('default');

  const [isLoadingLocation, setIsLoadingLocation] = useState(false);
  const [isLoadingBehavior, setIsLoadingBehavior] = useState(false);

  const [locationError, setLocationError] = useState<string>('');
  const [behaviorError, setBehaviorError] = useState<string>('');

  // Load current settings on mount
  useEffect(() => {
    let isMounted = true;

    const loadSettings = async () => {
      try {
        const [locationResult, behaviorResult] = await Promise.all([
          downloadManagerIpc.invoke.getDownloadLocation(),
          downloadManagerIpc.invoke.getDownloadBehavior(),
        ]);

        if (!isMounted) return;

        if (locationResult.success && locationResult.path) {
          setDownloadLocation(locationResult.path);
          setLocationError('');
        } else if (locationResult.error) {
          setLocationError(locationResult.error);
          topToast.warning(
            t('settings.browser.downloads.loadLocationFailed', 'Failed to load download location: {error}', {
              error: locationResult.error,
            }),
          );
        }

        if (behaviorResult.success && behaviorResult.behavior) {
          setDownloadBehavior(behaviorResult.behavior);
          setBehaviorError('');
        } else if (behaviorResult.error) {
          setBehaviorError(behaviorResult.error);
          topToast.warning(
            t('settings.browser.downloads.loadBehaviorFailed', 'Failed to load download behavior: {error}', {
              error: behaviorResult.error,
            }),
          );
        }
      } catch (error) {
        console.error('Failed to load download settings:', error);
        if (isMounted) {
          topToast.warning(t('settings.browser.downloads.loadError', 'Failed to load download settings!'));
        }
      }
    };

    loadSettings();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleChangeLocation = useCallback(async () => {
    setIsLoadingLocation(true);
    setLocationError('');
    try {
      const result = await downloadManagerIpc.invoke.openLocationDialog();
      if (result.success && result.path) {
        setDownloadLocation(result.path);
        setLocationError('');
        topToast.success(t('settings.browser.downloads.locationSuccess', 'Download location updated successfully!'));
      } else if (result.error && result.error !== 'Cancelled') {
        setLocationError(result.error);
        topToast.danger(
          t('settings.browser.downloads.updateLocationFailed', 'Failed to update location: {error}', {
            error: result.error,
          }),
        );
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      setLocationError(errorMessage);
      topToast.danger(t('settings.browser.downloads.locationError', 'Failed to open location dialog!'));
    } finally {
      setIsLoadingLocation(false);
    }
  }, []);

  const handleBehaviorChange = useCallback(async (value: string) => {
    const behavior = value as 'ask' | 'default';
    setIsLoadingBehavior(true);
    setBehaviorError('');
    try {
      const result = await downloadManagerIpc.invoke.setDownloadBehavior(behavior);
      if (result.success) {
        setDownloadBehavior(behavior);
        setBehaviorError('');
        topToast.success(t('settings.browser.downloads.behaviorSuccess', 'Download behavior updated successfully!'));
      } else {
        setBehaviorError(result.error || 'Unknown error');
        topToast.danger(
          t('settings.browser.downloads.updateBehaviorFailed', 'Failed to update behavior: {error}', {
            error: result.error,
          }),
        );
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      setBehaviorError(errorMessage);
      topToast.danger(t('settings.browser.downloads.behaviorError', 'Failed to update download behavior!'));
    } finally {
      setIsLoadingBehavior(false);
    }
  }, []);

  return {
    downloadLocation,
    downloadBehavior,
    isLoadingLocation,
    isLoadingBehavior,
    locationError,
    behaviorError,
    handleChangeLocation,
    handleBehaviorChange,
  };
}

/**
 * Settings component to configure default download behavior and persistent drop folder mappings.
 */
export default function Downloads() {
  const {t} = useTranslation();
  const {
    downloadLocation,
    downloadBehavior,
    isLoadingLocation,
    isLoadingBehavior,
    locationError,
    behaviorError,
    handleChangeLocation,
    handleBehaviorChange,
  } = useDownloadSettings();

  const locationTitle = t('settings.browser.downloads.location', 'Download Location');
  const locationDescription = t('settings.browser.downloads.locationDesc', 'Choose where downloaded files are saved');
  const behaviorTitle = t('settings.browser.downloads.behaviorTitle', 'Download Behavior');
  const behaviorDescription = t('settings.browser.downloads.behaviorDesc', 'Control how downloads are handled');

  const locationSearchTexts = useMemo(
    () => [
      locationTitle,
      locationDescription,
      'download',
      'location',
      'folder',
      'directory',
      'save',
      'download location',
      'change location',
      'save folder',
      'downloads path',
    ],
    [],
  );

  const behaviorSearchTexts = useMemo(
    () => [
      behaviorTitle,
      behaviorDescription,
      'download',
      'behavior',
      'ask',
      'default',
      'prompt',
      'automatic',
      'download behavior',
      'always ask where to save',
      'use default location',
    ],
    [],
  );

  return (
    <>
      <SettingsFilterItem searchTexts={locationSearchTexts}>
        <Card>
          <Card.Header>
            <Card.Title>
              <SettingsSearchHighlight text={locationTitle} />
            </Card.Title>
            <Card.Description>
              <SettingsSearchHighlight text={locationDescription} />
            </Card.Description>
          </Card.Header>

          <Card.Content>
            <TextField isInvalid={!!locationError}>
              <Input variant="secondary" value={downloadLocation} className="text-xs font-JetBrainsMono" />
              <FieldError>{t('common.errorWithMessage', 'Error: {error}', {error: locationError})}</FieldError>
            </TextField>
          </Card.Content>

          <Card.Footer>
            <Button variant="tertiary" isPending={isLoadingLocation} onPress={handleChangeLocation} fullWidth>
              {isLoadingLocation ? <Spinner size="sm" color="current" /> : <MoveToFolderIcon className="size-4" />}
              {t('settings.browser.downloads.changeLocation', 'Change Location')}
            </Button>
          </Card.Footer>
        </Card>
      </SettingsFilterItem>

      <SettingsFilterItem searchTexts={behaviorSearchTexts}>
        <Card>
          <Card.Header>
            <Card.Title>
              <SettingsSearchHighlight text={behaviorTitle} />
            </Card.Title>
            <Card.Description>
              <SettingsSearchHighlight text={behaviorDescription} />
            </Card.Description>
          </Card.Header>

          <Card.Content>
            <RadioGroup
              variant="secondary"
              value={downloadBehavior}
              isInvalid={!!behaviorError}
              isDisabled={isLoadingBehavior}
              onChange={handleBehaviorChange}
              isRequired>
              <div className="flex flex-row gap-x-4 mb-2">
                <Radio value="default" className="mt-0">
                  <Radio.Content>
                    <Radio.Control>
                      <Radio.Indicator />
                    </Radio.Control>
                    <SettingsSearchHighlight
                      text={t('settings.browser.downloads.useDefaultLocation', 'Use default location')}
                    />
                  </Radio.Content>
                </Radio>
                <Radio value="ask" className="mt-0">
                  <Radio.Content>
                    <Radio.Control>
                      <Radio.Indicator />
                    </Radio.Control>
                    <SettingsSearchHighlight
                      text={t('settings.browser.downloads.askWhereToSave', 'Always ask where to save')}
                    />
                  </Radio.Content>
                </Radio>
              </div>
              <FieldError>{t('common.errorWithMessage', 'Error: {error}', {error: behaviorError})}</FieldError>
            </RadioGroup>
          </Card.Content>
        </Card>
      </SettingsFilterItem>
    </>
  );
}
