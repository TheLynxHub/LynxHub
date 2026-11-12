import {Button, Separator} from '@heroui/react';
import {useHotkeysState} from '@lynx/redux/reducers/hotkeys';
import {formatHotkey} from '@lynx/utils';
import {Get_Default_Hotkeys, Hotkey_Names} from '@lynx_common/consts/hotkeys';
import {useTranslation} from '@lynx_shared/localization';
import AddBreadcrumb_Renderer from '@lynx_shared/sentry/Breadcrumbs';
import {
  AltArrowDownIcon,
  AltArrowUpIcon,
  DoubleAltArrowDownIcon,
  DoubleAltArrowUpIcon,
  TextSelectionIcon,
} from '@solar-icons/react/linear';
import {IDisposable} from '@xterm/xterm';
import {RefObject, useCallback, useEffect, useMemo, useState} from 'react';

import AnimateChild from '../../../../components/AnimateChild';
import LynxTooltip from '../../../../components/LynxTooltip';
import {XTermAPI} from '../../../../components/useXTerm';
import {useTerminalCommandNavigation} from '../../terminal/hooks/useTerminalCommandNavigation';

type Props = {xtermRef: RefObject<XTermAPI | null>};

export default function TerminalScroll({xtermRef}: Props) {
  const {t} = useTranslation();
  const hotkeys = useHotkeysState('hotkeys');
  const [currentScroll, setCurrentScroll] = useState<number | undefined>(undefined);
  const [baseY, setBaseY] = useState<number | undefined>(undefined);

  const hotkeyLabels = useMemo(() => {
    const safeHotkeys = Array.isArray(hotkeys) ? hotkeys : [];
    const defaults = Get_Default_Hotkeys();
    const resolveLabel = (name: string) => {
      const entry = safeHotkeys.find(h => h.name === name) ?? defaults.find(h => h.name === name) ?? null;
      const formatted = formatHotkey(entry);
      return formatted !== 'Not Set' ? ` (${formatted})` : '';
    };
    return {
      prev: resolveLabel(Hotkey_Names.terminalPrevCommand),
      next: resolveLabel(Hotkey_Names.terminalNextCommand),
      selectOutput: resolveLabel(Hotkey_Names.terminalSelectCommandOutput),
    };
  }, [hotkeys]);

  const {
    canScrollPrev,
    canScrollNext,
    canSelectOutput,
    scrollToPreviousCommand,
    scrollToNextCommand,
    selectCurrentCommandOutput,
  } = useTerminalCommandNavigation(xtermRef, {trackState: true});

  useEffect(() => {
    const disposables: IDisposable[] = [];
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let attached = false;

    const tryAttach = (): boolean => {
      if (attached) return true;
      const term = xtermRef.current?.terminal;
      if (!term) return false;

      attached = true;
      const syncScroll = () => {
        setCurrentScroll(term.buffer.active.viewportY);
        setBaseY(term.buffer.active.baseY);
      };

      syncScroll();
      disposables.push(term.onScroll(syncScroll));
      disposables.push(term.onWriteParsed(syncScroll));
      return true;
    };

    if (!tryAttach()) {
      pollTimer = setInterval(() => {
        if (tryAttach() && pollTimer !== null) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      }, 100);
    }

    return () => {
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      for (const d of disposables) {
        d.dispose();
      }
      disposables.length = 0;
    };
  }, [xtermRef]);

  const scrollTop = useCallback(() => {
    const term = xtermRef.current?.terminal;
    if (!term) return;

    AddBreadcrumb_Renderer('Terminal: Scroll to top');
    term.scrollToTop();
  }, [xtermRef]);

  const scrollBottom = useCallback(() => {
    const term = xtermRef.current?.terminal;
    if (!term) return;

    AddBreadcrumb_Renderer('Terminal: Scroll to bottom');
    term.scrollToBottom();
  }, [xtermRef]);

  const handleSelectOutput = useCallback(() => {
    if (selectCurrentCommandOutput()) {
      xtermRef.current?.terminal?.focus();
    }
  }, [selectCurrentCommandOutput, xtermRef]);

  const showScrollTop = currentScroll !== 0 && currentScroll !== undefined;
  const showScrollBottom = currentScroll !== undefined && currentScroll < (baseY || 0);
  const hasCommandButtons = canSelectOutput || canScrollPrev || canScrollNext;
  const hasScrollButtons = showScrollTop || showScrollBottom;

  const selectOutputText = t('topBar.scroll.selectCommandOutput', 'Select command output');
  const selectOutputLabel = `${selectOutputText}${hotkeyLabels.selectOutput}`;
  const prevCommandLabel = `${t('topBar.scroll.prevCommand', 'Previous command')}${hotkeyLabels.prev}`;
  const nextCommandLabel = `${t('topBar.scroll.nextCommand', 'Next command')}${hotkeyLabels.next}`;

  return (
    <>
      <AnimateChild show={canSelectOutput}>
        <LynxTooltip delay={500} content={selectOutputLabel}>
          <Button size="sm" variant="ghost" onPress={handleSelectOutput} aria-label={selectOutputLabel} isIconOnly>
            <TextSelectionIcon />
          </Button>
        </LynxTooltip>
      </AnimateChild>

      <AnimateChild show={canScrollPrev}>
        <LynxTooltip delay={500} content={prevCommandLabel}>
          <Button size="sm" variant="ghost" aria-label={prevCommandLabel} onPress={scrollToPreviousCommand} isIconOnly>
            <DoubleAltArrowUpIcon />
          </Button>
        </LynxTooltip>
      </AnimateChild>

      <AnimateChild show={canScrollNext}>
        <LynxTooltip delay={500} content={nextCommandLabel}>
          <Button size="sm" variant="ghost" onPress={scrollToNextCommand} aria-label={nextCommandLabel} isIconOnly>
            <DoubleAltArrowDownIcon />
          </Button>
        </LynxTooltip>
      </AnimateChild>

      <AnimateChild show={hasCommandButtons && hasScrollButtons}>
        <Separator variant="secondary" orientation="vertical" className="my-2 mx-0.5 h-4" />
      </AnimateChild>

      <AnimateChild show={showScrollTop}>
        <LynxTooltip delay={500} content={t('topBar.scroll.toTop', 'Scroll to top')}>
          <Button
            size="sm"
            variant="ghost"
            onPress={scrollTop}
            aria-label={t('topBar.scroll.toTop', 'Scroll to top')}
            isIconOnly>
            <AltArrowUpIcon />
          </Button>
        </LynxTooltip>
      </AnimateChild>

      <AnimateChild show={showScrollBottom}>
        <LynxTooltip delay={500} content={t('topBar.scroll.toBottom', 'Scroll to bottom')}>
          <Button
            size="sm"
            variant="ghost"
            onPress={scrollBottom}
            aria-label={t('topBar.scroll.toBottom', 'Scroll to bottom')}
            isIconOnly>
            <AltArrowDownIcon />
          </Button>
        </LynxTooltip>
      </AnimateChild>
    </>
  );
}
