import {Button, Card, Header, ScrollShadow, SearchField, Spinner} from '@heroui/react';
import {extensionsData} from '@lynx/plugins/extensions/loader';
import {settingsActions, useSettingsState} from '@lynx/redux/reducers/settings';
import {Terminal_Icon} from '@lynx_assets/icons';
import {SettingPage_Icon} from '@lynx_assets/icons/pages';
import {useTranslation} from '@lynx_shared/localization';
import {
  BoltIcon,
  CardIcon,
  DatabaseIcon,
  EarthIcon,
  KeyboardIcon,
  PuzzleIcon,
  RocketIcon,
  SpeedometerMiddleIcon,
  TrashBin2Icon,
} from '@solar-icons/react/bold-duotone';
import {AnimatePresence, motion} from 'framer-motion';
import Fuse from 'fuse.js';
import {memo, ReactNode, useCallback, useEffect, useMemo, useRef, useState, useTransition} from 'react';
import {useDispatch} from 'react-redux';

import {settingsSectionId} from './Container';
import {SettingsGeneralId} from './items/general';
import SettingsSearchHighlight from './SettingsSearchHighlight';

/** Represents a single navigable item inside a settings group */
export type GroupItem = {
  /** Icon displayed next to the item title */
  icon: ReactNode;
  /** Display title for the underlying item */
  title: string;
  /** Optional theme color override for specific visual impact (e.g., danger actions) */
  className?: string;
  /** Target section element ID to navigate to */
  elementId: string;
};

/** Props structure for a navigation grouping of items */
export type GroupProps = {
  /** Title header for the settings group */
  title: string;
  /** Array of nested navigation items within this group */
  items: GroupItem[];
  /** Whether the section indicates danger/destructive actions */
  danger?: boolean;
};

export const useSettingsGroupSections = (): GroupProps[] => {
  const {t, locale} = useTranslation();
  return useMemo(
    () => [
      {
        title: t('settings.nav.application', 'Application'),
        items: [
          {
            title: t('settings.nav.general', 'General'),
            icon: <SettingPage_Icon className="size-4 shrink-0 " />,
            elementId: settingsSectionId.SettingsGeneralId,
          },
          {
            title: t('settings.nav.startup', 'Startup'),
            icon: <RocketIcon className="size-4 shrink-0" />,
            elementId: settingsSectionId.SettingsStartupId,
          },
          {
            title: t('settings.nav.performance', 'Performance'),
            icon: <SpeedometerMiddleIcon className="size-4 shrink-0" />,
            elementId: settingsSectionId.SettingsPerformanceId,
          },
          {
            title: t('settings.nav.card', 'Card'),
            icon: <CardIcon className="size-4 shrink-0" />,
            elementId: settingsSectionId.SettingsCardId,
          },
          {
            title: t('settings.nav.terminal', 'Terminal'),
            icon: <Terminal_Icon className="size-4 shrink-0" />,
            elementId: settingsSectionId.SettingsTerminalId,
          },
          {
            title: t('settings.nav.browser', 'Browser'),
            icon: <EarthIcon className="size-4 shrink-0" />,
            elementId: settingsSectionId.SettingsBrowserId,
          },
          {
            title: t('settings.nav.browserExtensions', 'Browser Extensions'),
            icon: <PuzzleIcon className="size-4 shrink-0" />,
            elementId: settingsSectionId.SettingsBrowserExtensionsId,
          },
          {
            title: t('settings.nav.quickWeb', 'Quick Web'),
            icon: <BoltIcon className="size-4 shrink-0" />,
            elementId: settingsSectionId.SettingsQuickWebId,
          },
          {
            title: t('settings.nav.hotkeys', 'Hotkeys'),
            icon: <KeyboardIcon className="size-4 shrink-0" />,
            elementId: settingsSectionId.SettingsHotkeysId,
          },
        ],
      },
      {
        title: t('settings.nav.dataManagement', 'Data Management'),
        items: [
          {
            title: t('settings.nav.data', 'Data'),
            icon: <DatabaseIcon className="size-4 shrink-0" />,
            elementId: settingsSectionId.SettingsDataId,
          },
          {
            title: t('settings.nav.clearData', 'Clear'),
            icon: <TrashBin2Icon className="size-4 shrink-0" />,
            className: 'text-danger',
            elementId: settingsSectionId.SettingsClearId,
          },
        ],
      },
    ],
    [t, locale],
  );
};

/** Navigation bar group and items */
export const GroupSection = memo(({title, items, danger = false}: GroupProps) => {
  const dispatch = useDispatch();
  const selectedSection = useSettingsState('selectedSection');
  const setSelectedSection = useCallback(
    (value: string) => {
      dispatch(settingsActions.setSettingsState({key: 'selectedSection', value}));
    },
    [dispatch],
  );

  const targetSection = selectedSection || SettingsGeneralId;

  return (
    <div className="flex flex-col gap-y-2 text-start">
      <Header className={`font-semibold uppercase tracking-tight ${danger ? 'text-danger' : ''}`}>{title}</Header>
      <div className="flex flex-col gap-y-1">
        <AnimatePresence>
          {items.map(item => (
            <Button
              className={
                `duration-100 overflow-visible ${targetSection === item.elementId && 'cursor-default'}` +
                ` ${item.className}`
              }
              size="sm"
              variant="ghost"
              key={`${item.title}_settings_section`}
              onPress={() => setSelectedSection(item.elementId)}
              fullWidth>
              <div
                className={
                  'z-10 flex justify-start w-full items-center gap-x-1.5 text-[0.82rem] font-medium ' +
                  `${targetSection === item.elementId && 'text-accent-foreground'} transition duration-200`
                }>
                {item.icon}
                <SettingsSearchHighlight text={item.title} />
              </div>
              {targetSection === item.elementId && (
                <motion.div
                  layoutId="setting_nav_indicator"
                  transition={{duration: 0.4, type: 'spring'}}
                  className="absolute inset-0 z-0 bg-accent rounded-full"
                />
              )}
            </Button>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
});

/** Props for the SettingsPageNav component */
export type SettingsPageNavProps = {
  /** Map of section IDs to their searchable text descriptions */
  sectionTexts: Map<string, string>;
};

const SettingsPageNav = memo(({sectionTexts}: SettingsPageNavProps) => {
  const dispatch = useDispatch();
  const reduxSearchValue = useSettingsState('searchValue');
  const [inputValue, setInputValue] = useState(reduxSearchValue);
  const [isPending, startTransition] = useTransition();
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setInputValue(reduxSearchValue);
  }, [reduxSearchValue]);

  const handleSearchChange = useCallback(
    (value: string) => {
      setInputValue(value);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (!value) {
        dispatch(settingsActions.setSearchValue(''));
        return;
      }
      debounceTimerRef.current = setTimeout(() => {
        startTransition(() => {
          dispatch(settingsActions.setSearchValue(value));
        });
      }, 100);
    },
    [dispatch],
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const buttons = extensionsData.customizePages.settings.add.navButton;
  const groupSections = useSettingsGroupSections();
  const {t} = useTranslation();

  const matchedItemsByElementId = useMemo(() => {
    if (!reduxSearchValue) return null;
    const query = reduxSearchValue.trim().toLowerCase();
    if (!query) return null;

    const allItemsWithSearchFields = groupSections.flatMap(group =>
      group.items.map(item => ({
        item,
        title: item.title,
        groupTitle: group.title,
        sectionText: sectionTexts.get(item.elementId) ?? '',
      })),
    );

    const directMatches = allItemsWithSearchFields.filter(({title, groupTitle, sectionText}) =>
      `${title} ${groupTitle} ${sectionText}`.toLowerCase().includes(query),
    );

    if (directMatches.length > 0) {
      return new Set(directMatches.map(r => r.item.elementId));
    }

    if (query.length >= 2) {
      const fuse = new Fuse(allItemsWithSearchFields, {
        keys: ['title', 'groupTitle', 'sectionText'],
        threshold: 0.25,
        ignoreLocation: true,
        minMatchCharLength: 2,
      });
      const fuzzyResults = fuse.search(reduxSearchValue);
      return new Set(fuzzyResults.map(r => r.item.item.elementId));
    }

    return new Set<string>();
  }, [reduxSearchValue, sectionTexts, groupSections]);

  const groupsToRender = useMemo(() => {
    if (!matchedItemsByElementId) return groupSections;

    return groupSections
      .map(group => ({
        ...group,
        items: group.items.filter(item => matchedItemsByElementId.has(item.elementId)),
      }))
      .filter(group => group.items.length > 0);
  }, [matchedItemsByElementId, groupSections]);

  const isProcessing = isPending || inputValue !== reduxSearchValue;

  return (
    <Card variant="secondary" className="h-full my-2 w-48 shrink-0 px-0">
      <Card.Header className="flex flex-row gap-x-2 items-center px-4">
        <SettingPage_Icon className="size-5" />
        <SettingsSearchHighlight text={t('settings.title', 'Settings')} />
      </Card.Header>
      <Card.Content className="flex flex-col">
        <SearchField className="mx-1.5" value={inputValue} onChange={handleSearchChange}>
          <SearchField.Group>
            {isProcessing ? (
              <Spinner
                size="sm"
                className="size-4 shrink-0 ml-3 text-muted"
                aria-label={t('settings.searching', 'Searching...')}
              />
            ) : (
              <SearchField.SearchIcon />
            )}
            <SearchField.Input
              spellCheck="false"
              aria-label={t('settings.search', 'Search settings...')}
              placeholder={t('settings.search', 'Search settings...')}
            />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>

        <ScrollShadow className="h-full flex flex-col gap-y-3 px-4" hideScrollBar>
          {groupsToRender.length === 0 && reduxSearchValue && (
            <div className="px-3 text-xs text-muted">
              {t('settings.nav.noSectionsMatch', 'No sections match "{query}".', {query: reduxSearchValue})}
            </div>
          )}

          {groupsToRender.map(section => (
            <GroupSection key={section.title} {...section} />
          ))}
          {buttons.map((Btn, index) => (
            <Btn key={index} />
          ))}
        </ScrollShadow>
      </Card.Content>
    </Card>
  );
});

export default SettingsPageNav;
