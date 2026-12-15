import {Key, Tabs} from '@heroui/react';
import MarkdownViewer from '@lynx/components/MarkdownViewer';
import {extensionsData} from '@lynx/plugins/extensions/loader';
import {usePluginsState} from '@lynx/redux/reducers/plugins';
import {getPluginReadmeUrl} from '@lynx_common/utils/plugins';
import {useTranslation} from '@lynx_shared/localization';
import {useDebounceBreadcrumb} from '@lynx_shared/sentry/Breadcrumbs';
import {HistoryIcon, HomeAngle2Icon} from '@solar-icons/react/bold-duotone';
import {AnimatePresence, motion} from 'framer-motion';
import {isNil} from 'lodash-es';
import {useEffect, useMemo, useState} from 'react';

import ChangelogList from './ChangelogList';

/**
 * Props for the {@link PluginPreviewBody} component.
 */
interface PluginPreviewBodyProps {
  /** Indicates if the currently selected plugin is installed. */
  isInstalled: boolean;
}

/**
 * Body content of the plugin preview panel.
 * Includes a tabbed view for "Readme" and "Changelog".
 * Defaults to "Changelog" if the plugin is installed, otherwise defaults to "Readme".
 */
export default function PluginPreviewBody({isInstalled}: PluginPreviewBodyProps) {
  const {t} = useTranslation();
  const selectedPlugin = usePluginsState('selectedPlugin');
  const [currentTabKey, setCurrentTabKey] = useState<Key | undefined>('changelog');

  useDebounceBreadcrumb('Plugin tab', [currentTabKey]);

  // Synchronize the default tab based on whether the plugin is installed.
  useEffect(() => {
    setCurrentTabKey(isInstalled ? 'changelog' : 'readme');
  }, [isInstalled]);

  /** Optional replacement component for Markdown rendering, provided by extensions. */
  const ReplacementMarkdownViewer = extensionsData.replaceMarkdownViewer;

  /** Resolves the raw README URL from the selected plugin's repository. */
  const readmeUrl = useMemo(() => {
    const repoUrl = selectedPlugin?.url;
    return getPluginReadmeUrl(repoUrl) || '';
  }, [selectedPlugin?.url]);

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col overflow-hidden">
      <Tabs
        variant="secondary"
        className="w-full shrink-0"
        selectedKey={currentTabKey}
        onSelectionChange={setCurrentTabKey}>
        <Tabs.ListContainer className="border-b border-border">
          <Tabs.List className="w-fit min-w-0! gap-x-1" aria-label={t('common.options', 'Options')}>
            <Tabs.Tab id="readme" className="w-auto px-3 h-9 gap-x-1.5 text-sm">
              <HomeAngle2Icon className="size-4 shrink-0" />
              <span>{t('plugins.readme', 'Readme')}</span>
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="changelog" className="w-auto px-3 h-9 gap-x-1.5 text-sm">
              <HistoryIcon className="size-4 shrink-0" />
              <span>{t('plugins.changelog', 'Changelog')}</span>
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
      </Tabs>

      <div className="flex-1 min-h-0 overflow-hidden">
        <AnimatePresence mode="wait">
          {currentTabKey === 'readme' && (
            <motion.div
              key="readme"
              exit={{opacity: 0, y: -12}}
              animate={{opacity: 1, y: 0}}
              transition={{duration: 0.2}}
              initial={{opacity: 0, y: 12}}
              className="size-full overflow-hidden">
              {isNil(ReplacementMarkdownViewer) ? (
                <MarkdownViewer urlType="raw" url={readmeUrl} />
              ) : (
                <ReplacementMarkdownViewer repoPath={selectedPlugin?.url || ''} />
              )}
            </motion.div>
          )}

          {currentTabKey === 'changelog' && <ChangelogList />}
        </AnimatePresence>
      </div>
    </div>
  );
}
