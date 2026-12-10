import {Avatar, Button} from '@heroui/react';
import {SiDiscord, SiPatreon} from '@icons-pack/react-simple-icons';
import {extensionsData} from '@lynx/plugins/extensions/loader';
import {hasCardsByPath} from '@lynx/plugins/modules';
import {useAppState} from '@lynx/redux/reducers/app';
import {usePluginsState} from '@lynx/redux/reducers/plugins';
import {useSettingsState} from '@lynx/redux/reducers/settings';
import {useUserState} from '@lynx/redux/reducers/user';
import {
  AgentPage_Icon,
  AudioPage_Icon,
  DashboardPage_Icon,
  GamePage_Icon,
  HomePage_Icon,
  ImagePage_Icon,
  OthersPage_Icon,
  PluginPage_Icon,
  SettingPage_Icon,
  TextPage_Icon,
  ToolsPage_Icon,
} from '@lynx_assets/icons/pages';
import {DISCORD_SERVER, PageID, PageTitles, PATREON_URL} from '@lynx_common/consts';
import {getCacheUrl, getFallbackString} from '@lynx_common/utils';
import {useTranslation} from '@lynx_shared/localization';
import {isEmpty} from 'lodash-es';
import {useMemo} from 'react';

import NavigationDock, {NavItem} from './Dock';
import Tooltip from './Tooltip';

type Props = {tabID?: string; pageID?: string};

/**
 * Navigation component for the main content pages (Home, Image Gen, Text Gen, etc.).
 * Dynamically renders items based on available modules and extensions.
 */
export const ContentsNav = ({pageID}: Props = {}) => {
  const {t, locale} = useTranslation();
  const contentBar = useMemo(() => extensionsData.navBar.addButton.contentBar, []);

  const contentItems: NavItem[] = useMemo(() => {
    const result: NavItem[] = [
      {icon: <HomePage_Icon className="size-full" />, title: t('nav.home', PageTitles.home), path: PageID.home},
    ];

    if (hasCardsByPath(PageID.imageGen) || !isEmpty(extensionsData.customizePages.image.add.cardsContainer)) {
      result.push({
        icon: <ImagePage_Icon className="size-full" />,
        title: t('nav.imageGen', PageTitles.imageGen),
        path: PageID.imageGen,
      });
    }

    if (hasCardsByPath(PageID.textGen) || !isEmpty(extensionsData.customizePages.text.add.cardsContainer)) {
      result.push({
        icon: <TextPage_Icon className="size-full scale-110" />,
        title: t('nav.textGen', PageTitles.textGen),
        path: PageID.textGen,
      });
    }

    if (hasCardsByPath(PageID.audioGen) || !isEmpty(extensionsData.customizePages.audio.add.cardsContainer)) {
      result.push({
        icon: <AudioPage_Icon className="size-full" />,
        title: t('nav.audioGen', PageTitles.audioGen),
        path: PageID.audioGen,
      });
    }

    if (hasCardsByPath(PageID.agents) || !isEmpty(extensionsData.customizePages.agents.add.cardsContainer)) {
      result.push({
        icon: <AgentPage_Icon className="size-full" />,
        title: t('nav.agents', PageTitles.agents),
        path: PageID.agents,
      });
    }

    if (hasCardsByPath(PageID.tools) || !isEmpty(extensionsData.customizePages.tools.add.cardsContainer)) {
      result.push({
        icon: <ToolsPage_Icon className="size-full" />,
        title: t('nav.tools', PageTitles.tools),
        path: PageID.tools,
      });
    }

    if (hasCardsByPath(PageID.others) || !isEmpty(extensionsData.customizePages.others.add.cardsContainer)) {
      result.push({
        icon: <OthersPage_Icon className="size-full" />,
        title: t('nav.others', PageTitles.others),
        path: PageID.others,
      });
    }

    if (hasCardsByPath(PageID.games) || !isEmpty(extensionsData.customizePages.games.add.cardsContainer)) {
      result.push({
        icon: <GamePage_Icon className="size-full" />,
        title: t('nav.games', PageTitles.games),
        path: PageID.games,
      });
    }

    // Custom extension pages with position 'top' (or unspecified)
    const customPages = extensionsData.router.pages || [];
    for (const page of customPages) {
      if (page.position === 'bottom' || page.position === 'hidden') continue;
      result.push({
        icon: page.icon,
        title: page.title,
        path: page.id,
      });
    }

    return result;
  }, [t, locale]);

  return (
    <>
      <NavigationDock pageID={pageID} tabId="contents" items={contentItems} />
      {!isEmpty(contentBar) && contentBar.map((NavButton, index) => <NavButton key={index} />)}
    </>
  );
};

/**
 * Navigation component for settings and system pages (Dashboard, Plugins, Settings).
 * Displays badges for updates and sync status.
 */
export function SettingsNav({pageID}: Props = {}) {
  const {t, locale} = useTranslation();
  const settingsBar = useMemo(() => extensionsData.navBar.addButton.settingsBar, []);

  const syncList = usePluginsState('syncList');
  const appUpdateAvailable = useSettingsState('updateAvailable');
  const isLoggedIn = useUserState('isLoggedIn');
  const userData = useUserState('userData');

  const settingsItems: NavItem[] = useMemo(() => {
    const dashboardBadge = appUpdateAvailable;
    const pluginsBadge = !isEmpty(syncList) ? syncList.length : false;

    const dashboardIcon = isLoggedIn ? (
      <Avatar className="size-full scale-140">
        <Avatar.Image src={getCacheUrl(userData.imageUrl)} />
        <Avatar.Fallback>{getFallbackString(userData.name)}</Avatar.Fallback>
      </Avatar>
    ) : (
      <DashboardPage_Icon className="size-full" />
    );

    const result: NavItem[] = [
      {
        icon: dashboardIcon,
        title: t('nav.dashboard', PageTitles.dashboard),
        path: PageID.dashboard,
        badge: dashboardBadge,
      },
      {
        icon: <PluginPage_Icon className="size-full" />,
        title: t('nav.plugins', PageTitles.plugins),
        path: PageID.plugins,
        badge: pluginsBadge,
      },
    ];

    // Custom extension pages with position 'bottom'
    const customPages = extensionsData.router.pages || [];
    for (const page of customPages) {
      if (page.position === 'bottom') {
        result.push({
          icon: page.icon,
          title: page.title,
          path: page.id,
        });
      }
    }

    result.push({
      icon: <SettingPage_Icon className="size-full" />,
      title: t('nav.settings', PageTitles.settings),
      path: PageID.settings,
    });

    return result;
  }, [t, locale, syncList, appUpdateAvailable, isLoggedIn, userData]);

  return (
    <div className="flex flex-col items-center gap-2">
      <CommunityLinks />
      <NavigationDock pageID={pageID} tabId="settings" items={settingsItems} />
      {!isEmpty(settingsBar) && settingsBar.map((NavButton, index) => <NavButton key={index} />)}
    </div>
  );
}

/**
 * Subtle community and support icon links displayed above the bottom settings dock.
 */
function CommunityLinks() {
  const {t} = useTranslation();
  const darkMode = useAppState('darkMode');

  const discordLabel = t('nav.joinDiscord', 'Join Discord');
  const patreonLabel = t('nav.supportPatreon', 'Support on Patreon');

  return (
    <div className="flex items-center justify-center gap-1">
      <Tooltip isDark={darkMode} content={discordLabel}>
        <Button
          size="sm"
          variant="ghost"
          aria-label={discordLabel}
          onPress={() => window.open(DISCORD_SERVER)}
          className="text-muted hover:text-[#5865F2] transition-colors cursor-pointer"
          isIconOnly>
          <SiDiscord className="size-4" />
        </Button>
      </Tooltip>
      <Tooltip isDark={darkMode} content={patreonLabel}>
        <Button
          size="sm"
          variant="ghost"
          aria-label={patreonLabel}
          onPress={() => window.open(PATREON_URL)}
          className="text-muted hover:text-LynxPurple transition-colors cursor-pointer"
          isIconOnly>
          <SiPatreon className="size-3.5" />
        </Button>
      </Tooltip>
    </div>
  );
}
