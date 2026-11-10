import {Button, ButtonGroup, Chip, Description, Key, Label, ListBox, Popover, Select, Spinner} from '@heroui/react';
import {topToast} from '@lynx/layouts/ToastProviders';
import storageIpc from '@lynx_shared/ipc/storage';
import utilsIpc from '@lynx_shared/ipc/utils';
import {useTranslation} from '@lynx_shared/localization';
import {BroomIcon} from '@solar-icons/react/bold-duotone';
import {useCallback, useEffect, useState} from 'react';

import DescriptionGrid from '../../../../components/DescriptionGrid';
import SettingsFilterItem from '../../SettingsFilterItem';
import SettingsSearchHighlight from '../../SettingsSearchHighlight';

export type CacheStats = {
  entryCount: number;
  totalSize: number;
  totalSizeFormatted: string;
  lastCleanup: number;
  lastCleanupFormatted: string;
};

export default function ImageCache() {
  const {t, locale, direction} = useTranslation();
  const [isClearCacheOpen, setIsClearCacheOpen] = useState<boolean>(false);
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState<boolean>(true);
  const [isClearing, setIsClearing] = useState<boolean>(false);
  const [intervalDays, setIntervalDays] = useState<string>('30');
  const [maxSize, setMaxSize] = useState<string>('536870912');

  const loadCacheStats = useCallback(async () => {
    try {
      setIsLoadingStats(true);
      const stats = await utilsIpc.getImageCacheStats();
      setCacheStats(stats);
    } catch (error) {
      console.error('Failed to load cache stats:', error);
      topToast.danger(t('settings.clear.imageCacheDetails.loadStatsFailed', 'Failed to load cache statistics'));
    } finally {
      setIsLoadingStats(false);
    }
  }, []);

  // Load cache stats and settings on mount
  useEffect(() => {
    loadCacheStats();

    storageIpc.get('app').then(data => {
      if (data.imageCacheIntervalDays !== undefined) {
        setIntervalDays(String(data.imageCacheIntervalDays));
      }
      if (data.imageCacheMaxSize !== undefined) {
        let size = data.imageCacheMaxSize;
        if (size === 524288000) {
          size = 536870912;
          storageIpc.update('app', {imageCacheMaxSize: size});
        }
        setMaxSize(String(size));
      }
    });
  }, [loadCacheStats]);

  const handleIntervalChange = useCallback(
    (key: Key | null) => {
      if (!key || typeof key === 'number') return;
      const days = parseInt(key, 10);
      setIntervalDays(key);
      storageIpc.update('app', {imageCacheIntervalDays: days});
      topToast.success(t('settings.clear.imageCacheDetails.intervalUpdated', 'Cache cleanup interval updated'));
    },
    [t, locale],
  );

  const handleMaxSizeChange = useCallback(
    (key: Key | null) => {
      if (!key || typeof key === 'number') return;
      const bytes = parseInt(key, 10);
      setMaxSize(key);
      storageIpc.update('app', {imageCacheMaxSize: bytes});
      topToast.success(t('settings.clear.imageCacheDetails.maxSizeUpdated', 'Max cache size limit updated'));
    },
    [t, locale],
  );

  const handleClearImageCache = useCallback(async () => {
    try {
      setIsClearing(true);
      setIsClearCacheOpen(false);
      const result = await utilsIpc.clearImageCache();
      if (result.success) {
        topToast.success(
          t(
            'settings.clear.imageCacheDetails.clearedSuccess',
            'Image cache cleared successfully: {{count}} files deleted',
            {
              count: result.clearedEntries,
            },
          ),
        );
        await loadCacheStats();
      } else {
        topToast.danger(t('settings.clear.imageCacheDetails.clearedFailed', 'Failed to clear image cache'));
      }
    } catch (error) {
      console.error('Failed to clear image cache:', error);
      topToast.danger(t('settings.clear.imageCacheDetails.clearedFailed', 'Failed to clear image cache'));
    } finally {
      setIsClearing(false);
    }
  }, [loadCacheStats, t]);

  const itemsLabel = t('settings.clear.imageCacheDetails.cachedItems', 'Cached Items:');
  const sizeLabel = t('settings.clear.imageCacheDetails.cacheSize', 'Cache Size:');
  const lastCleanupLabel = t('settings.clear.imageCacheDetails.lastCleanup', 'Last Cleanup:');
  const autoIntervalLabel = t('settings.clear.imageCacheDetails.autoInterval', 'Auto Cleanup Interval');
  const maxSizeLabel = t('settings.clear.imageCacheDetails.maxSizeLimit', 'Max Cache Size Limit');
  const clearNowLabel = t('settings.clear.imageCacheDetails.clearNow', 'Clear Image Cache');

  return (
    <div className="flex flex-col gap-4 mt-2">
      {isLoadingStats ? (
        <div className="flex justify-center items-center py-4">
          <Spinner size="sm" />
        </div>
      ) : cacheStats ? (
        <>
          <SettingsFilterItem
            searchTexts={[
              itemsLabel,
              sizeLabel,
              lastCleanupLabel,
              'cached items',
              'cache size',
              'last cleanup',
              'image cache stats',
              'stored images',
            ]}>
            <DescriptionGrid
              items={[
                {
                  key: 'cached_items',
                  label: <SettingsSearchHighlight text={itemsLabel} />,
                  content: (
                    <Chip size="sm" color="accent" variant="soft">
                      {cacheStats.entryCount}
                    </Chip>
                  ),
                },
                {
                  key: 'cached_size',
                  label: <SettingsSearchHighlight text={sizeLabel} />,
                  content: (
                    <Chip size="sm" variant="soft" color="warning">
                      {cacheStats.totalSizeFormatted}
                    </Chip>
                  ),
                },
                {
                  key: 'last_cleanup',
                  label: <SettingsSearchHighlight text={lastCleanupLabel} />,
                  content: (
                    <span className="text-xs text-muted">{new Date(cacheStats.lastCleanup).toLocaleDateString()}</span>
                  ),
                },
              ]}
              columns={3}
            />
          </SettingsFilterItem>

          <div className="flex flex-col gap-4 mt-2 w-full text-left">
            <SettingsFilterItem
              searchTexts={[
                autoIntervalLabel,
                'Auto Cleanup Interval',
                'cleanup',
                'image cache',
                'interval',
                'clear frequency',
                'auto cleanup',
                'weekly',
                'monthly',
                'quarterly',
                'never',
              ]}>
              <Select className="w-full" value={intervalDays} onChange={handleIntervalChange}>
                <Label>
                  <SettingsSearchHighlight text={autoIntervalLabel} />
                </Label>
                <Select.Trigger>
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Description>
                  <SettingsSearchHighlight
                    text={t(
                      'settings.clear.imageCacheDetails.autoIntervalDesc',
                      'How often the image cache is automatically cleaned. Set to Never to disable automatic clearing.',
                    )}
                  />
                </Description>
                <Select.Popover>
                  <ListBox dir={direction}>
                    <ListBox.Item id="7" textValue={t('settings.clear.imageCacheDetails.weekly', 'Weekly (7 days)')}>
                      <ListBox.ItemIndicator />
                      <div className="flex flex-col">
                        <Label>
                          <SettingsSearchHighlight
                            text={t('settings.clear.imageCacheDetails.weekly', 'Weekly (7 days)')}
                          />
                        </Label>
                        <Description>
                          <SettingsSearchHighlight
                            text={t('settings.clear.imageCacheDetails.weeklyDesc', 'Clear expired cache every 7 days.')}
                          />
                        </Description>
                      </div>
                    </ListBox.Item>
                    <ListBox.Item
                      id="30"
                      textValue={t('settings.clear.imageCacheDetails.monthly', 'Monthly (30 days)')}>
                      <ListBox.ItemIndicator />
                      <div className="flex flex-col">
                        <Label>
                          <SettingsSearchHighlight
                            text={t('settings.clear.imageCacheDetails.monthly', 'Monthly (30 days)')}
                          />
                        </Label>
                        <Description>
                          <SettingsSearchHighlight
                            text={t(
                              'settings.clear.imageCacheDetails.monthlyDesc',
                              'Clear expired cache every 30 days.',
                            )}
                          />
                        </Description>
                      </div>
                    </ListBox.Item>
                    <ListBox.Item
                      id="90"
                      textValue={t('settings.clear.imageCacheDetails.quarterly', 'Quarterly (90 days)')}>
                      <ListBox.ItemIndicator />
                      <div className="flex flex-col">
                        <Label>
                          <SettingsSearchHighlight
                            text={t('settings.clear.imageCacheDetails.quarterly', 'Quarterly (90 days)')}
                          />
                        </Label>
                        <Description>
                          <SettingsSearchHighlight
                            text={t(
                              'settings.clear.imageCacheDetails.quarterlyDesc',
                              'Clear expired cache every 90 days.',
                            )}
                          />
                        </Description>
                      </div>
                    </ListBox.Item>
                    <ListBox.Item id="0" textValue={t('settings.clear.imageCacheDetails.never', 'Never')}>
                      <ListBox.ItemIndicator />
                      <div className="flex flex-col">
                        <Label>
                          <SettingsSearchHighlight text={t('settings.clear.imageCacheDetails.never', 'Never')} />
                        </Label>
                        <Description>
                          <SettingsSearchHighlight
                            text={t(
                              'settings.clear.imageCacheDetails.neverDesc',
                              'Disable automatic periodic clearing.',
                            )}
                          />
                        </Description>
                      </div>
                    </ListBox.Item>
                  </ListBox>
                </Select.Popover>
              </Select>
            </SettingsFilterItem>

            <SettingsFilterItem
              searchTexts={[
                maxSizeLabel,
                'Max Cache Size Limit',
                'image cache size',
                'cache limit',
                'max size',
                '100 mb',
                '256 mb',
                '512 mb',
                '1 gb',
                '2 gb',
                '5 gb',
              ]}>
              <Select value={maxSize} className="w-full" onChange={handleMaxSizeChange}>
                <Label>
                  <SettingsSearchHighlight text={maxSizeLabel} />
                </Label>
                <Select.Trigger>
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Description>
                  <SettingsSearchHighlight
                    text={t(
                      'settings.clear.imageCacheDetails.maxSizeDesc',
                      'The maximum amount of disk space allocated for cached images.',
                    )}
                  />
                </Description>
                <Select.Popover>
                  <ListBox dir={direction}>
                    <ListBox.Item id="104857600" textValue="100 MB">
                      <ListBox.ItemIndicator />
                      <div className="flex flex-col">
                        <Label>
                          <SettingsSearchHighlight text="100 MB" />
                        </Label>
                        <Description>
                          <SettingsSearchHighlight
                            text={t('settings.clear.imageCacheDetails.smallLimit', 'Small cache size limit.')}
                          />
                        </Description>
                      </div>
                    </ListBox.Item>
                    <ListBox.Item id="268435456" textValue="256 MB">
                      <ListBox.ItemIndicator />
                      <div className="flex flex-col">
                        <Label>
                          <SettingsSearchHighlight text="256 MB" />
                        </Label>
                        <Description>
                          <SettingsSearchHighlight
                            text={t('settings.clear.imageCacheDetails.mediumLowLimit', 'Medium-low cache size limit.')}
                          />
                        </Description>
                      </div>
                    </ListBox.Item>
                    <ListBox.Item id="536870912" textValue="512 MB">
                      <ListBox.ItemIndicator />
                      <div className="flex flex-col">
                        <Label>
                          <SettingsSearchHighlight text="512 MB" />
                        </Label>
                        <Description>
                          <SettingsSearchHighlight
                            text={t('settings.clear.imageCacheDetails.standardLimit', 'Standard cache size limit.')}
                          />
                        </Description>
                      </div>
                    </ListBox.Item>
                    <ListBox.Item id="1073741824" textValue="1 GB">
                      <ListBox.ItemIndicator />
                      <div className="flex flex-col">
                        <Label>
                          <SettingsSearchHighlight text="1 GB" />
                        </Label>
                        <Description>
                          <SettingsSearchHighlight
                            text={t('settings.clear.imageCacheDetails.largeLimit', 'Large cache size limit.')}
                          />
                        </Description>
                      </div>
                    </ListBox.Item>
                    <ListBox.Item id="2147483648" textValue="2 GB">
                      <ListBox.ItemIndicator />
                      <div className="flex flex-col">
                        <Label>
                          <SettingsSearchHighlight text="2 GB" />
                        </Label>
                        <Description>
                          <SettingsSearchHighlight
                            text={t('settings.clear.imageCacheDetails.veryLargeLimit', 'Very large cache size limit.')}
                          />
                        </Description>
                      </div>
                    </ListBox.Item>
                    <ListBox.Item id="5368709120" textValue="5 GB">
                      <ListBox.ItemIndicator />
                      <div className="flex flex-col">
                        <Label>
                          <SettingsSearchHighlight text="5 GB" />
                        </Label>
                        <Description>
                          <SettingsSearchHighlight
                            text={t('settings.clear.imageCacheDetails.maximumLimit', 'Maximum cache size limit.')}
                          />
                        </Description>
                      </div>
                    </ListBox.Item>
                  </ListBox>
                </Select.Popover>
              </Select>
            </SettingsFilterItem>
          </div>

          <SettingsFilterItem
            searchTexts={[
              clearNowLabel,
              'Clear Image Cache',
              'clear image cache',
              'delete cached images',
              'purge cache',
              'clean image cache',
            ]}>
            <div className="mt-2 w-full">
              {cacheStats.entryCount === 0 || isClearing ? (
                <Button variant="danger-soft" isPending={isClearing} fullWidth isDisabled>
                  {isClearing ? <Spinner size="sm" color="current" /> : <BroomIcon />}
                  <SettingsSearchHighlight text={clearNowLabel} />
                </Button>
              ) : (
                <Popover isOpen={isClearCacheOpen} onOpenChange={setIsClearCacheOpen}>
                  <Popover.Trigger>
                    <Button variant="danger-soft" isPending={isClearing} fullWidth>
                      {isClearing ? <Spinner size="sm" color="current" /> : <BroomIcon />}
                      <SettingsSearchHighlight text={clearNowLabel} />
                    </Button>
                  </Popover.Trigger>
                  <Popover.Content>
                    <Popover.Arrow />
                    <Popover.Dialog className="w-90">
                      <Popover.Heading>
                        <SettingsSearchHighlight text={clearNowLabel} />
                      </Popover.Heading>
                      <p className="mt-1 text-sm text-muted">
                        {t(
                          'settings.clear.imageCacheDetails.confirmMessage',
                          'Clear {{count}} cached images ({{size}})?',
                          {
                            count: cacheStats.entryCount,
                            size: cacheStats.totalSizeFormatted,
                          },
                        )}
                      </p>
                      <ButtonGroup className="mt-2" fullWidth>
                        <Button size="sm" variant="danger-soft" onPress={handleClearImageCache}>
                          <BroomIcon />
                          {t('common.clear', 'Clear')}
                        </Button>
                        <Button size="sm" variant="secondary" onPress={() => setIsClearCacheOpen(false)}>
                          {t('common.cancel', 'Cancel')}
                        </Button>
                      </ButtonGroup>
                    </Popover.Dialog>
                  </Popover.Content>
                </Popover>
              )}
            </div>
          </SettingsFilterItem>
        </>
      ) : (
        <span className="text-sm text-muted">
          <SettingsSearchHighlight
            text={t('settings.clear.imageCacheDetails.failedLoadInfo', 'Failed to load cache information')}
          />
        </span>
      )}
    </div>
  );
}
