import {Button} from '@heroui/react';
import {topToast} from '@lynx/layouts/ToastProviders';
import {cardsActions} from '@lynx/redux/reducers/cards';
import {useTabsState} from '@lynx/redux/reducers/tabs';
import {triggerActions} from '@lynx/redux/reducers/triggers';
import {AppDispatch} from '@lynx/redux/store';
import {RunningCard} from '@lynx/types';
import applicationIpc from '@lynx_shared/ipc/application';
import contextMenuIpc from '@lynx_shared/ipc/contextMenu';
import {useTranslation} from '@lynx_shared/localization';
import {CopyIcon} from '@solar-icons/react/bold-duotone/copy';
import {GlobeIcon} from '@solar-icons/react/bold-duotone/globe';
import {LinkIcon} from '@solar-icons/react/bold-duotone/link';
import {SquareTopDownIcon} from '@solar-icons/react/bold-duotone/square-top-down';
import {memo, useCallback, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {useDispatch} from 'react-redux';

type TermLinkTooltipProps = {
  uri: string | null;
  anchorPos: {x: number; y: number} | null;
  cardType?: RunningCard['type'];
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onClose: () => void;
};

const EDGE_PADDING = 8;
const VERTICAL_OFFSET = 10;

/**
 * Floating interactive hover tooltip for terminal links (web URLs & OSC 8 hyperlinks).
 * Displays the target URI, a click hint, and quick actions without stealing focus from xterm.
 */
const TermLinkTooltip = memo(
  ({uri, anchorPos, cardType, onMouseEnter, onMouseLeave, onClose}: TermLinkTooltipProps) => {
    const {t} = useTranslation();
    const dispatch = useDispatch<AppDispatch>();
    const activeTab = useTabsState('activeTab');
    const tooltipRef = useRef<HTMLDivElement | null>(null);
    const [position, setPosition] = useState<{left: number; top: number; placement: 'above' | 'below'}>({
      left: -9999,
      top: -9999,
      placement: 'above',
    });

    useLayoutEffect(() => {
      if (!uri || !anchorPos || !tooltipRef.current) return;

      const rect = tooltipRef.current.getBoundingClientRect();
      const maxLeft = Math.max(EDGE_PADDING, window.innerWidth - rect.width - EDGE_PADDING);
      const left = Math.min(Math.max(EDGE_PADDING, anchorPos.x - rect.width / 2), maxLeft);

      const aboveTop = anchorPos.y - rect.height - VERTICAL_OFFSET;
      const belowTop = anchorPos.y + VERTICAL_OFFSET + 14;
      const placement = aboveTop >= EDGE_PADDING ? 'above' : 'below';
      const top =
        placement === 'above' ? aboveTop : Math.min(belowTop, window.innerHeight - rect.height - EDGE_PADDING);

      setPosition({left, top, placement});
    }, [uri, anchorPos]);

    const handleCopy = useCallback(async () => {
      if (!uri) return;
      try {
        await navigator.clipboard.writeText(uri);
        topToast.success(t('terminal.linkTooltip.urlCopied', 'URL copied to clipboard'));
        onClose();
      } catch (e) {
        console.error('Failed to copy link:', e);
        topToast.warning(t('common.copyFail', 'Failed to copy. Please try again.'));
      }
    }, [uri, onClose, t]);

    const handleOpenExternal = useCallback(() => {
      if (!uri) return;
      applicationIpc.send.openUrlDefaultBrowser(uri);
      onClose();
    }, [uri, onClose]);

    const handleOpenInApp = useCallback(() => {
      if (!uri) return;
      if (cardType === 'both' && activeTab) {
        dispatch(cardsActions.setRunningCardCustomAddress({tabId: activeTab, address: uri}));
        dispatch(cardsActions.setRunningCardView({tabId: activeTab, view: 'browser'}));
        dispatch(triggerActions.trigger('clearBrowserFail'));
      } else {
        contextMenuIpc.send.rightClickItems.newTab(uri);
      }
      onClose();
    }, [uri, cardType, activeTab, dispatch, onClose]);

    if (!uri || !anchorPos) return null;

    const isHttpUrl = /^https?:\/\//i.test(uri);

    return createPortal(
      <div
        className={
          'xterm-hover fixed z-50 flex w-max max-w-[min(26rem,calc(100vw-1rem))] flex-col gap-1.5 ' +
          'rounded-xl border border-border bg-surface/95 p-2 shadow-xl backdrop-blur-md'
        }
        role="tooltip"
        ref={tooltipRef}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        style={{left: `${position.left}px`, top: `${position.top}px`}}>
        {/* Transparent hover bridge so moving from the link into the tooltip never hits a dead zone */}
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 ${position.placement === 'above' ? 'top-full h-2.5' : 'bottom-full h-5'}`}
        />
        <div dir="ltr" className="flex items-center gap-2 rounded-lg bg-surface-secondary/75 px-2.5 py-1.5">
          <LinkIcon className="size-3.5 shrink-0 text-accent" />
          <span className="line-clamp-2 font-JetBrainsMono text-xs break-all text-foreground">{uri}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="tertiary" onPress={handleCopy}>
            <CopyIcon className="size-3.5 shrink-0" />
            {t('terminal.linkTooltip.copyUrl', 'Copy URL')}
          </Button>

          <Button size="sm" variant="tertiary" onPress={handleOpenExternal}>
            <SquareTopDownIcon className="size-3.5 shrink-0" />
            {t('terminal.linkTooltip.openExternal', 'External Browser')}
          </Button>

          {isHttpUrl && (
            <Button size="sm" variant="primary" onPress={handleOpenInApp}>
              <GlobeIcon className="size-3.5 shrink-0" />
              {t('terminal.linkTooltip.openInApp', 'LynxHub Tab')}
            </Button>
          )}
        </div>

        <span className="px-0.5 text-[11px] text-muted/80">{t('terminal.linkTooltip.hint', 'Click link to open')}</span>
      </div>,
      document.body,
    );
  },
);

export default TermLinkTooltip;
