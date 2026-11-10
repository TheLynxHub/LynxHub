import {Avatar, Button, Card, Chip, LinkIcon} from '@heroui/react';
import {SiDiscord, SiGithub, SiGmail, SiX} from '@icons-pack/react-simple-icons';
import SettingsSection from '@lynx/components/SettingsSection';
import {Scales_Icon} from '@lynx_assets/icons';
import {
  APP_BUILD_NUMBER,
  APP_DETAILED_DESCRIPTION,
  APP_ICON_TRANSPARENT,
  APP_NAME,
  APP_VERSION_FORMAT,
  DISCORD_SERVER,
  EMAIL,
  GITHUB_URL,
  LICENSE_NAME,
  LICENSE_PAGE,
  LYNXHUB_DOCS,
  LYNXHUB_WEBSITE,
  X_URL,
} from '@lynx_common/consts';
import {useTranslation} from '@lynx_shared/localization';
import {CopyIcon, DocumentTextIcon, EarthIcon, InfoCircleIcon} from '@solar-icons/react/bold-duotone';
import {memo, useCallback} from 'react';

import {topToast} from '../../../layouts/ToastProviders';

export const DashboardAboutId = 'settings_about_elem';

/** Information about application and developer */
const DashboardAbout = memo(() => {
  const {t} = useTranslation();
  const copyText = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      topToast.info(t('common.copiedToClipboardWithName', {text}, `Copied to clipboard: ${text}`));
    } catch (e) {
      console.error('Failed to copy text:', e);
      topToast.warning(t('dashboard.about.failedToCopy', 'Failed to copy to clipboard!'));
    }
  }, []);

  const socialLinks = [
    {
      name: t('common.website', 'Website'),
      icon: <EarthIcon className="size-5" />,
      action: () => window.open(LYNXHUB_WEBSITE),
      actionIcon: <LinkIcon className="size-3.5" />,
    },
    {
      name: t('common.docs', 'Docs'),
      icon: <DocumentTextIcon className="size-5" />,
      action: () => window.open(LYNXHUB_DOCS),
      actionIcon: <LinkIcon className="size-3.5" />,
    },
    {
      name: 'Gmail',
      icon: <SiGmail className="size-5" />,
      action: () => copyText(EMAIL),
      actionIcon: <CopyIcon className="size-4" />,
    },
    {
      name: 'GitHub',
      icon: <SiGithub className="size-5" />,
      action: () => window.open(GITHUB_URL),
      actionIcon: <LinkIcon className="size-3.5" />,
    },
    {
      name: 'Discord',
      icon: <SiDiscord className="size-5" />,
      action: () => window.open(DISCORD_SERVER),
      actionIcon: <LinkIcon className="size-3.5" />,
    },
    {
      name: 'X',
      icon: <SiX className="size-5" />,
      action: () => window.open(X_URL),
      actionIcon: <LinkIcon className="size-3.5" />,
    },
    {
      name: LICENSE_NAME,
      icon: <Scales_Icon className="size-5" />,
      action: () => window.open(LICENSE_PAGE),
      actionIcon: <LinkIcon className="size-3.5" />,
    },
  ];

  return (
    <SettingsSection
      id={DashboardAboutId}
      title={t('nav.about', 'About')}
      icon={<InfoCircleIcon className="size-5" />}
      itemsCenter>
      <div className="w-full max-w-4xl mx-auto space-y-4">
        {/* App Info Card */}
        <Card className="overflow-hidden border-none bg-transparent shadow-none">
          <div className="flex flex-col items-center gap-4">
            <Avatar className="size-24 rounded-none">
              <Avatar.Image src={APP_ICON_TRANSPARENT} />
            </Avatar>

            <div className="text-center space-y-3">
              <h1 className="text-2xl font-bold">{APP_NAME}</h1>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <Chip size="sm" color="success" variant="secondary">
                  {APP_VERSION_FORMAT}
                </Chip>
                <Chip size="sm" variant="secondary">
                  {t('about.build', 'Build {number}', {number: APP_BUILD_NUMBER})}
                </Chip>
                <Chip size="sm" color="accent" variant="secondary">
                  Chromium {window.electron.process.versions.chrome}
                </Chip>
              </div>

              <p className="text-sm text-muted max-w-2xl leading-relaxed">
                {t('about.detailedDescription', APP_DETAILED_DESCRIPTION)}
              </p>
            </div>
          </div>
        </Card>

        {/* Social Links */}
        <div className="flex flex-wrap gap-2">
          {socialLinks.map(link => (
            <Button key={link.name} onPress={link.action} className="group bg-surface text-surface-foreground">
              {link.icon}
              <span>{link.name}</span>
              <span className="opacity-0 group-hover:opacity-60 transition-opacity">{link.actionIcon}</span>
            </Button>
          ))}
        </div>
      </div>
    </SettingsSection>
  );
});

DashboardAbout.displayName = 'DashboardAbout';

export default DashboardAbout;
