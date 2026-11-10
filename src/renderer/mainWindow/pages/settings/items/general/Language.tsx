import {Button, Description, Input, Key, Label, ListBox, Select, TextField} from '@heroui/react';
import {topToast} from '@lynx/layouts/ToastProviders';
import localizationIpc from '@lynx_shared/ipc/localization';
import {useTranslation} from '@lynx_shared/localization';
import {FolderDownIcon, FolderOpenIcon, GlobeIcon} from '@solar-icons/react/bold-duotone';
import {useCallback, useState} from 'react';

import SettingsFilterItem from '../../SettingsFilterItem';
import SettingsSearchHighlight from '../../SettingsSearchHighlight';

/**
 * Component to select the application language, view active font, and manage language packages.
 */
export default function LanguageSetting() {
  const {t, locale, availableLanguages, customFont, setLocale, direction} = useTranslation();
  const [fontInputValue, setFontInputValue] = useState<string>(customFont || '');

  const onLanguageChange = useCallback(
    async (key: Key | null) => {
      if (!key || typeof key === 'number') return;
      const targetId = String(key);
      await setLocale(targetId);
      topToast.success(t('settings.general.languageUpdated', 'Language updated successfully'));
    },
    [setLocale, t],
  );

  const onFontBlur = useCallback(async () => {
    if (fontInputValue !== customFont) {
      await setLocale(locale, fontInputValue.trim());
      topToast.success(t('settings.general.fontUpdated', 'Font preference updated'));
    }
  }, [fontInputValue, customFont, locale, setLocale, t]);

  const onOpenFolder = useCallback(async () => {
    try {
      await localizationIpc.openFolder();
    } catch (e) {
      console.error('Failed to open localizations folder:', e);
    }
  }, []);

  const onImportLanguage = useCallback(async () => {
    try {
      const imported = await localizationIpc.importLanguage();
      if (imported) {
        topToast.success(t('settings.general.languagePackImported', 'Language pack imported successfully'));
        // Re-read available languages
        const list = await localizationIpc.getAvailable();
        if (list.length > 0) {
          const newest = list[list.length - 1];
          await setLocale(newest.id);
        }
      }
    } catch (e) {
      console.error('Failed to import language pack:', e);
      topToast.danger(t('settings.general.languagePackImportFailed', 'Failed to import language pack'));
    }
  }, [setLocale, t]);

  const labelText = t('settings.general.languageTitle', 'Language & Font');
  const descriptionText = t(
    'settings.general.languageDesc',
    'Choose your display language and preferred font configuration.',
  );

  return (
    <SettingsFilterItem
      searchTexts={[
        labelText,
        descriptionText,
        'language',
        'locale',
        'font',
        'translation',
        'persian',
        'farsi',
        'english',
        'rtl',
        'ltr',
        'زبان',
        'فارسی',
      ]}>
      <div className="flex flex-col gap-y-3">
        <Select value={locale} onChange={onLanguageChange}>
          <Label className="flex items-center gap-x-2">
            <GlobeIcon className="size-4 text-accent" />
            <SettingsSearchHighlight text={labelText} />
          </Label>
          <Select.Trigger>
            <Select.Value className="flex flex-row items-center gap-x-2" />
            <Select.Indicator />
          </Select.Trigger>
          <Description>
            <SettingsSearchHighlight text={descriptionText} />
          </Description>
          <Select.Popover>
            <ListBox dir={direction}>
              {availableLanguages.map(lang => (
                <ListBox.Item id={lang.id} key={lang.id} textValue={`${lang.name} ${lang.nativeName}`}>
                  <ListBox.ItemIndicator />
                  <div className="flex flex-col">
                    <Label className="flex items-center gap-x-2">
                      <span>{lang.nativeName}</span>
                      {lang.name !== lang.nativeName && <span className="text-xs text-muted">({lang.name})</span>}
                    </Label>
                    <Description className="text-xs text-muted">
                      {lang.direction.toUpperCase()} •{' '}
                      {lang.font?.family || t('settings.general.defaultFont', 'Default Font')}
                    </Description>
                  </div>
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>

        <div className="flex flex-row items-center gap-x-2 pt-1">
          <Button size="sm" variant="tertiary" className="text-xs" onPress={onOpenFolder}>
            <FolderOpenIcon className="size-3.5 text-muted" />
            {t('settings.general.openLocalizationFolder', 'Open Localizations Folder')}
          </Button>

          <Button size="sm" variant="tertiary" className="text-xs" onPress={onImportLanguage}>
            <FolderDownIcon className="size-3.5 text-muted" />
            {t('settings.general.importLanguage', 'Import Language Pack')}
          </Button>
        </div>

        <TextField className="mt-1" value={fontInputValue} onChange={setFontInputValue}>
          <Label className="text-xs text-muted">{t('settings.general.customFont', 'Custom Font Family')}</Label>
          <Input
            onBlur={onFontBlur}
            className="text-xs"
            placeholder={t('settings.general.customFontPlaceholder', 'e.g. Vazirmatn, Nunito, Rubik...')}
          />
          <Description className="text-[11px] text-muted">
            {t('settings.general.customFontDesc', 'Override UI font family (leave empty to use language default)')}
          </Description>
        </TextField>
      </div>
    </SettingsFilterItem>
  );
}
