import applicationIpc from '@lynx_shared/ipc/application';
import contextMenuIpc from '@lynx_shared/ipc/contextMenu';
import {useTranslation} from '@lynx_shared/localization';
import {ExportIcon, LinkIcon, SquareTopDownIcon} from '@solar-icons/react/bold-duotone';
import {memo} from 'react';

import Separator from './Separator';
import {ActionButton, createActionHandler} from './Utils';

type LinksProps = {
  /** The URL to perform actions on */
  url: string;
};

/**
 * Component that renders context menu actions for links.
 * Includes options to open in new tab, open in default browser, and copy link.
 */
export const Links = memo(function Links({url}: LinksProps) {
  const {t} = useTranslation();
  if (!url) return null;

  return (
    <>
      <ActionButton
        onPress={createActionHandler(() => {
          contextMenuIpc.send.rightClickItems.newTab(url);
        })}
        icon={<SquareTopDownIcon className="size-3.5" />}
        title={t('contextMenu.openLinkNewTab', 'Open link in new tab')}
      />
      <ActionButton
        onPress={createActionHandler(() => {
          applicationIpc.send.openUrlDefaultBrowser(url);
        })}
        icon={<ExportIcon className="size-4" />}
        title={t('contextMenu.openLinkDefaultBrowser', 'Open link in default browser')}
      />
      <ActionButton
        onPress={createActionHandler(async () => {
          try {
            await navigator.clipboard.writeText(url);
          } catch (e) {
            console.error('Failed to copy link address:', e);
          }
        })}
        icon={<LinkIcon className="size-4" />}
        title={t('contextMenu.copyLinkAddress', 'Copy Link Address')}
      />
      <Separator />
    </>
  );
});
