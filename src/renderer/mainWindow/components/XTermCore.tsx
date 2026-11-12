import {CommandDecorationClickEvent} from '@lynx/features/session/terminal/addons/DecorationAddon';
import TerminalCommand from '@lynx/features/session/terminal/commandDetection/TerminalCommand';
import CommandDetailsPopover from '@lynx/features/session/terminal/components/CommandDetailsPopover';
import TermStickers from '@lynx/features/session/terminal/components/TermStickers';
import {useAppState} from '@lynx/redux/reducers/app';
import {useTerminalStat} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {FitAddon} from '@xterm/addon-fit';
import {IProgressState} from '@xterm/addon-progress';
import {SearchAddon} from '@xterm/addon-search';
import {SerializeAddon} from '@xterm/addon-serialize';
import {Terminal as XTerminal} from '@xterm/xterm';
import {forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef, useState} from 'react';
import {useDispatch} from 'react-redux';

import {RunningCard} from '../types';
import {useXTerm, XTermAPI} from './useXTerm';

const MIN_RESIZE_COLS = 95;
const MIN_RESIZE_ROWS = 22;

export type {XTermAPI};

export interface XTermCoreProps {
  id: string;
  type?: RunningCard['type'];
  onReady?: (api: XTermAPI) => void;
  className?: string;

  // Optional external addons
  serializeAddon?: SerializeAddon;
  searchAddon?: SearchAddon;

  // Optional settings overrides (defaults from terminal settings)
  fontSize?: number;
  scrollBack?: number;
  cursorStyle?: 'block' | 'underline' | 'bar';
  cursorInactiveStyle?: 'none' | 'block' | 'underline' | 'bar' | 'outline';
  blinkCursor?: boolean;
  resizeDelay?: number;
  fontLoadTimeout?: number;
  commandStatusDots?: boolean;
  lineNumbers?: boolean;
  flowControl?: boolean;
  richPathLinkifier?: boolean;
  overviewRulerSearchHighlights?: boolean;
  termStickers?: boolean;

  // Enable PTY write (for interactive terminals)
  enablePtyWrite?: boolean;

  // Enable resize IPC notifications
  enableResizeNotify?: boolean;

  // Minimum resize constraints (set to 0 to disable)
  minResizeCols?: number;
  minResizeRows?: number;

  // Terminal progress callback (ConEmu OSC 9;4 sequence)
  onProgress?: (progress: IProgressState) => void;
}

const XTermCore = memo(
  forwardRef<XTermAPI, XTermCoreProps>(
    (
      {
        id,
        type,
        onReady,
        className = '',
        serializeAddon,
        searchAddon,
        fontSize: fontSizeOverride,
        scrollBack: scrollBackOverride,
        cursorStyle: cursorStyleOverride,
        cursorInactiveStyle: cursorInactiveStyleOverride,
        blinkCursor: blinkCursorOverride,
        resizeDelay: resizeDelayOverride,
        fontLoadTimeout: fontLoadTimeoutOverride,
        commandStatusDots: commandStatusDotsOverride,
        lineNumbers: lineNumbersOverride,
        flowControl: flowControlOverride,
        richPathLinkifier: richPathLinkifierOverride,
        overviewRulerSearchHighlights: overviewRulerSearchHighlightsOverride,
        termStickers: termStickersOverride,
        enablePtyWrite = true,
        enableResizeNotify = true,
        minResizeCols = MIN_RESIZE_COLS,
        minResizeRows = MIN_RESIZE_ROWS,
        onProgress,
      },
      ref,
    ) => {
      const terminalContainerRef = useRef<HTMLDivElement | null>(null);
      const lineNumbersContainerRef = useRef<HTMLDivElement | null>(null);
      const dispatch = useDispatch<AppDispatch>();
      const darkMode = useAppState('darkMode');
      const terminalSettings = useTerminalStat();

      const [popoverCommand, setPopoverCommand] = useState<TerminalCommand | null>(null);
      const [popoverRect, setPopoverRect] = useState<DOMRect | null>(null);
      const [isPopoverOpen, setIsPopoverOpen] = useState(false);
      const lastClosedRef = useRef<{id: string; time: number} | null>(null);

      // Use overrides or fall back to settings
      const fontSize = fontSizeOverride ?? terminalSettings.fontSize;
      const scrollBack = scrollBackOverride ?? terminalSettings.scrollBack;
      const cursorStyle = cursorStyleOverride ?? terminalSettings.cursorStyle;
      const cursorInactiveStyle = cursorInactiveStyleOverride ?? terminalSettings.cursorInactiveStyle;
      const blinkCursor = blinkCursorOverride ?? terminalSettings.blinkCursor;
      const resizeDelay = resizeDelayOverride ?? terminalSettings.resizeDelay;
      const fontLoadTimeout = fontLoadTimeoutOverride ?? terminalSettings.fontLoadTimeout ?? 3000;
      const useConpty = terminalSettings.useConpty;
      const enableLigatures = terminalSettings.enableLigatures;
      const outputColor = terminalSettings.outputColor;
      const openLinkNewTab = terminalSettings.openLinkNewTab;
      const commandStatusDots = commandStatusDotsOverride ?? terminalSettings.commandStatusDots ?? true;
      const lineNumbers = lineNumbersOverride ?? terminalSettings.lineNumbers ?? true;
      const flowControl = flowControlOverride ?? terminalSettings.flowControl ?? true;
      const richPathLinkifier = richPathLinkifierOverride ?? terminalSettings.richPathLinkifier ?? true;
      const overviewRulerSearchHighlights =
        overviewRulerSearchHighlightsOverride ?? terminalSettings.overviewRulerSearchHighlights ?? true;
      const termStickers = termStickersOverride ?? terminalSettings.termStickers ?? true;

      const handleCommandClick = useCallback((event: CommandDecorationClickEvent) => {
        const closed = lastClosedRef.current;
        if (closed && closed.id === event.command.id && Date.now() - closed.time < 300) {
          lastClosedRef.current = null;
          return;
        }
        lastClosedRef.current = null;
        setPopoverCommand(event.command);
        setPopoverRect(event.rect);
        setIsPopoverOpen(true);
      }, []);

      const handlePopoverOpenChange = useCallback(
        (open: boolean) => {
          if (!open && popoverCommand) {
            lastClosedRef.current = {id: popoverCommand.id, time: Date.now()};
          }
          setIsPopoverOpen(open);
        },
        [popoverCommand],
      );

      useEffect(() => {
        if (!commandStatusDots) {
          setIsPopoverOpen(false);
        }
      }, [commandStatusDots]);

      const apiRef = useXTerm({
        id,
        terminalContainerRef,
        lineNumbersContainerRef,
        onReady,
        outputColor,
        openLinkNewTab,
        richPathLinkifier,
        commandStatusDots,
        lineNumbers,
        flowControl,
        overviewRulerSearchHighlights,
        onCommandClick: handleCommandClick,
        serializeAddon,
        searchAddon,
        fontSize,
        scrollBack,
        cursorStyle,
        cursorInactiveStyle,
        blinkCursor,
        resizeDelay,
        fontLoadTimeout,
        enablePtyWrite,
        enableResizeNotify,
        minResizeCols,
        minResizeRows,
        onProgress,
        darkMode,
        dispatch,
        useConpty,
        enableLigatures,
        type,
      });

      // Expose API via ref - only updates when apiRef is set
      useImperativeHandle(
        ref,
        () =>
          apiRef.current || {
            terminal: null as unknown as XTerminal,
            fitAddon: null as unknown as FitAddon,
            clear: () => {},
            reset: () => {},
            getSelection: () => '',
            clearSelection: () => {},
            write: () => {},
            fit: () => {},
          },
        [],
      );

      const terminalPaddingLeftClass = commandStatusDots ? 'pl-5' : lineNumbers ? 'pl-2' : 'pl-3';

      return (
        <div dir="ltr" className={`flex size-full min-h-0 overflow-hidden ${className}`}>
          <div
            aria-hidden="true"
            ref={lineNumbersContainerRef}
            className={lineNumbers ? 'lynx-terminal-line-numbers shrink-0 select-none overflow-hidden' : 'hidden'}
          />
          <div className={`min-w-0 flex-1 h-full ${terminalPaddingLeftClass}`}>
            <div className="relative size-full">
              <div className="size-full" ref={terminalContainerRef} />
              <TermStickers
                enabled={termStickers}
                containerRef={terminalContainerRef}
                store={apiRef.current?.termStickers}
                terminal={apiRef.current?.terminal ?? null}
              />
            </div>
          </div>
          {commandStatusDots && (
            <CommandDetailsPopover
              ptyId={id}
              isOpen={isPopoverOpen}
              command={popoverCommand}
              anchorRect={popoverRect}
              canRerun={enablePtyWrite}
              onOpenChange={handlePopoverOpenChange}
              terminal={apiRef.current?.terminal ?? null}
            />
          )}
        </div>
      );
    },
  ),
);

export default XTermCore;
