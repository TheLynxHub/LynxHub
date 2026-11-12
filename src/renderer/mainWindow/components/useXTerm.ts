import DecorationAddon, {CommandDecorationClickEvent} from '@lynx/features/session/terminal/addons/DecorationAddon';
import LineNumbersAddon from '@lynx/features/session/terminal/addons/LineNumbersAddon';
import RichLinkifierAddon from '@lynx/features/session/terminal/addons/RichLinkifierAddon';
import ShellIntegrationAddon from '@lynx/features/session/terminal/addons/ShellIntegrationAddon';
import parseTerminalColors from '@lynx/features/session/terminal/colorHandler';
import CommandDetectionStore from '@lynx/features/session/terminal/commandDetection/CommandDetectionStore';
import {FlowControl} from '@lynx/features/session/terminal/flowControl';
import TermStickersStore from '@lynx/features/session/terminal/stickers/TermStickersStore';
import {getRendererMode, getTheme, getWindowPty} from '@lynx/features/session/terminal/utils';
import {AppDispatch} from '@lynx/redux/store';
import {TerminalUseConpty} from '@lynx_common/types/ipc';
import applicationIpc from '@lynx_shared/ipc/application';
import filesIpc from '@lynx_shared/ipc/files';
import ptyIpc from '@lynx_shared/ipc/pty';
import {t} from '@lynx_shared/localization';
import {CanvasAddon} from '@xterm/addon-canvas';
import {ClipboardAddon} from '@xterm/addon-clipboard';
import {FitAddon} from '@xterm/addon-fit';
import {LigaturesAddon} from '@xterm/addon-ligatures';
import {IProgressState, ProgressAddon} from '@xterm/addon-progress';
import {SearchAddon} from '@xterm/addon-search';
import {SerializeAddon} from '@xterm/addon-serialize';
import {Unicode11Addon} from '@xterm/addon-unicode11';
import {WebLinksAddon} from '@xterm/addon-web-links';
import {WebglAddon} from '@xterm/addon-webgl';
import {Terminal as XTerminal} from '@xterm/xterm';
import FontFaceObserver from 'fontfaceobserver';
import {isEmpty, isEqual} from 'lodash-es';
import {RefObject, useCallback, useEffect, useRef} from 'react';

import {topToast} from '../layouts/ToastProviders';
import {cardsActions} from '../redux/reducers/cards';
import {useTabCwd, useTabsState} from '../redux/reducers/tabs';
import {triggerActions} from '../redux/reducers/triggers';
import {RunningCard} from '../types';

const FONT_FAMILY = 'JetBrainsMono';

// Trim leading whitespace on CanvasRenderingContext2D.font to fix @xterm canvas/webgl atlas falling back to 10px sans-serif
if (typeof CanvasRenderingContext2D !== 'undefined') {
  const fontDescriptor = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
  if (fontDescriptor?.set) {
    const originalSet = fontDescriptor.set;
    Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', {
      ...fontDescriptor,
      set(value: unknown) {
        return originalSet.call(this, typeof value === 'string' ? value.trimStart() : value);
      },
    });
  }
}

export interface XTermAPI {
  terminal: XTerminal;
  fitAddon: FitAddon;
  shellIntegrationAddon?: ShellIntegrationAddon;
  decorationAddon?: DecorationAddon;
  commandDetectionStore?: CommandDetectionStore;
  termStickers?: TermStickersStore;
  clear: () => void;
  reset: () => void;
  getSelection: () => string;
  clearSelection: () => void;
  write: (data: string) => void;
  fit: () => void;
}

export interface UseXTermProps {
  id: string;
  terminalContainerRef: RefObject<HTMLDivElement | null>;
  lineNumbersContainerRef?: RefObject<HTMLDivElement | null>;
  onReady?: (api: XTermAPI) => void;
  outputColor: boolean;
  serializeAddon?: SerializeAddon;
  searchAddon?: SearchAddon;
  fontSize: number;
  scrollBack: number;
  cursorStyle: 'block' | 'underline' | 'bar';
  cursorInactiveStyle: 'none' | 'block' | 'underline' | 'bar' | 'outline';
  blinkCursor: boolean;
  resizeDelay: number;
  fontLoadTimeout: number;
  enablePtyWrite: boolean;
  enableResizeNotify: boolean;
  minResizeCols: number;
  minResizeRows: number;
  onProgress?: (progress: IProgressState) => void;
  darkMode: boolean;
  dispatch: AppDispatch;
  useConpty: TerminalUseConpty;
  enableLigatures: boolean;
  openLinkNewTab: boolean;
  richPathLinkifier?: boolean;
  commandStatusDots?: boolean;
  lineNumbers?: boolean;
  flowControl?: boolean;
  overviewRulerSearchHighlights?: boolean;
  linkTooltip?: boolean;
  onCommandClick?: (event: CommandDecorationClickEvent) => void;
  onLinkHover?: (event: MouseEvent, uri: string) => void;
  onLinkLeave?: (immediate?: boolean) => void;
  type?: RunningCard['type'];
}

export const useXTerm = ({
  id,
  terminalContainerRef,
  lineNumbersContainerRef,
  onReady,
  outputColor,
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
  openLinkNewTab,
  richPathLinkifier = true,
  commandStatusDots = true,
  lineNumbers = true,
  flowControl = true,
  overviewRulerSearchHighlights = true,
  linkTooltip = true,
  onCommandClick,
  onLinkHover,
  onLinkLeave,
  type,
}: UseXTermProps) => {
  const activeTab = useTabsState('activeTab');
  const activeTabCwd = useTabCwd(activeTab);

  const terminal = useRef<XTerminal | null>(null);
  const fitAddon = useRef<FitAddon | null>(null);
  const shellIntegrationAddonRef = useRef<ShellIntegrationAddon | null>(null);
  const decorationAddonRef = useRef<DecorationAddon | null>(null);
  const lineNumbersAddonRef = useRef<LineNumbersAddon | null>(null);
  const richLinkifierAddonRef = useRef<RichLinkifierAddon | null>(null);
  const termStickersRef = useRef<TermStickersStore | null>(null);
  const commandStatusDotsRef = useRef<boolean>(commandStatusDots);
  const lineNumbersRef = useRef<boolean>(lineNumbers);
  const flowControlEnabledRef = useRef<boolean>(flowControl);
  const flowControlRef = useRef<FlowControl | null>(null);
  const richPathLinkifierRef = useRef<boolean>(richPathLinkifier);
  const activeTabCwdRef = useRef<string>(activeTabCwd);
  const linkTooltipRef = useRef<boolean>(linkTooltip);
  const onCommandClickRef = useRef(onCommandClick);
  const onLinkHoverRef = useRef(onLinkHover);
  const onLinkLeaveRef = useRef(onLinkLeave);
  const openLinkNewTabRef = useRef(openLinkNewTab);
  const activeTabRef = useRef(activeTab);
  const typeRef = useRef(type);
  const apiRef = useRef<XTermAPI | null>(null);

  useEffect(() => {
    activeTabCwdRef.current = activeTabCwd;
  }, [activeTabCwd]);

  useEffect(() => {
    onCommandClickRef.current = onCommandClick;
  }, [onCommandClick]);

  useEffect(() => {
    onLinkHoverRef.current = onLinkHover;
  }, [onLinkHover]);

  useEffect(() => {
    onLinkLeaveRef.current = onLinkLeave;
  }, [onLinkLeave]);

  useEffect(() => {
    openLinkNewTabRef.current = openLinkNewTab;
  }, [openLinkNewTab]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    typeRef.current = type;
  }, [type]);

  const canResize = useCallback(() => {
    if (!fitAddon.current) return false;
    try {
      const dims = fitAddon.current.proposeDimensions();
      if (!dims || dims.cols <= 0 || dims.rows <= 0) return false;
      if (minResizeCols === 0 && minResizeRows === 0) return true;
      return dims.cols > minResizeCols && dims.rows > minResizeRows;
    } catch {
      return false;
    }
  }, [minResizeCols, minResizeRows]);

  // Initialize terminal
  useEffect(() => {
    const terminalContainer = terminalContainerRef.current;
    if (!terminalContainer || terminal.current) return;

    let xTerm: XTerminal | null = null;
    let onResizeDisposable: {dispose: () => void} | null = null;
    let onDataDisposable: {dispose: () => void} | null = null;
    let onCommandClickDisposable: {dispose: () => void} | null = null;
    let onScrollDisposable: {dispose: () => void} | null = null;
    let rafId: number | null = null;
    let destroyed = false;

    const activateLink = (event: MouseEvent, uri: string) => {
      onLinkLeaveRef.current?.(true);
      if (!openLinkNewTabRef.current && event.button !== 1 && typeRef.current === 'both') {
        dispatch(cardsActions.setRunningCardCustomAddress({tabId: activeTabRef.current, address: uri}));
        dispatch(cardsActions.setRunningCardView({tabId: activeTabRef.current, view: 'browser'}));
        dispatch(triggerActions.trigger('clearBrowserFail'));
      } else {
        window.open(uri);
      }
    };

    const loadTerminal = async (fontFamily: string = 'monospace') => {
      const sysInfo = await applicationIpc.invoke.getSystemInfo();
      const windowsPty = getWindowPty(sysInfo, useConpty);
      const renderMode = getRendererMode();

      // Bail out if component unmounted while awaiting system info
      if (destroyed) return;

      xTerm = new XTerminal({
        allowProposedApi: true,
        fontFamily,
        scrollOnUserInput: true,
        scrollback: scrollBack,
        cursorBlink: blinkCursor,
        fontSize,
        cursorStyle,
        cursorInactiveStyle,
        windowsPty,
        theme: getTheme(darkMode),
        overviewRuler: overviewRulerSearchHighlights ? {width: 14} : {width: 0},
        linkHandler: {
          activate: (event, text) => activateLink(event, text),
          hover: (event, text) => {
            if (linkTooltipRef.current) onLinkHoverRef.current?.(event, text);
          },
          leave: () => {
            onLinkLeaveRef.current?.();
          },
        },
      });

      terminal.current = xTerm;

      fitAddon.current = new FitAddon();
      xTerm.loadAddon(fitAddon.current);
      xTerm.loadAddon(new Unicode11Addon());
      xTerm.unicode.activeVersion = '11';
      xTerm.loadAddon(new ClipboardAddon());

      const shellIntegrationAddon = new ShellIntegrationAddon();
      shellIntegrationAddonRef.current = shellIntegrationAddon;
      xTerm.loadAddon(shellIntegrationAddon);

      const decorationAddon = new DecorationAddon(shellIntegrationAddon, commandStatusDotsRef.current);
      decorationAddonRef.current = decorationAddon;
      xTerm.loadAddon(decorationAddon);
      onCommandClickDisposable = decorationAddon.onCommandClick(event => onCommandClickRef.current?.(event));

      const termStickersStore = new TermStickersStore();
      termStickersStore.setTerminal(xTerm);
      termStickersRef.current = termStickersStore;

      xTerm.loadAddon(
        new WebLinksAddon(activateLink, {
          hover: (event, uri) => {
            if (linkTooltipRef.current) onLinkHoverRef.current?.(event, uri);
          },
          leave: () => {
            onLinkLeaveRef.current?.();
          },
        }),
      );
      onScrollDisposable = xTerm.onScroll(() => onLinkLeaveRef.current?.(true));

      const richLinkifierAddon = new RichLinkifierAddon({
        enabled: richPathLinkifierRef.current,
        getCwd: () => shellIntegrationAddonRef.current?.cwd || activeTabCwdRef.current || '',
        onOpenUrl: activateLink,
        onOpenPath: filePath => filesIpc.openPath(filePath),
        checkPathsExist: paths => filesIpc.checkPathsExist(paths),
      });
      richLinkifierAddonRef.current = richLinkifierAddon;
      xTerm.loadAddon(richLinkifierAddon);

      // Load optional external addons
      if (serializeAddon) xTerm.loadAddon(serializeAddon);
      if (searchAddon) xTerm.loadAddon(searchAddon);

      xTerm.open(terminalContainer);

      if (lineNumbersContainerRef) {
        const lineNumbersAddon = new LineNumbersAddon(lineNumbersContainerRef.current, lineNumbersRef.current);
        lineNumbersAddonRef.current = lineNumbersAddon;
        xTerm.loadAddon(lineNumbersAddon);
      }

      // Store reference for use in requestAnimationFrame callback
      const termRef = xTerm;
      const fitRef = fitAddon.current;

      // Wait for next frame to ensure renderer is initialized before fitting
      rafId = requestAnimationFrame(() => {
        rafId = null;

        // Guard: terminal was disposed before this frame fired
        if (destroyed || !termRef) return;

        if (renderMode === 'webgl') {
          try {
            const webglAddon = new WebglAddon();
            webglAddon.onContextLoss(() => {
              console.warn('WebGL context lost, falling back to CanvasAddon');
              webglAddon.dispose();
              try {
                if (!destroyed && termRef) {
                  termRef.loadAddon(new CanvasAddon());
                }
              } catch (canvasErr) {
                console.warn('Failed to load CanvasAddon as WebGL context loss fallback:', canvasErr);
              }
            });
            termRef.loadAddon(webglAddon);
          } catch (e) {
            console.warn('Failed to load WebGL addon, falling back to canvas:', e);
            try {
              termRef.loadAddon(new CanvasAddon());
            } catch (canvasErr) {
              console.warn('Failed to load CanvasAddon as WebGL fallback:', canvasErr);
            }
          }
        } else {
          try {
            termRef.loadAddon(new CanvasAddon());
          } catch (e) {
            console.warn('Failed to load CanvasAddon:', e);
          }
        }

        // Load ligatures addon if enabled
        if (enableLigatures) {
          try {
            termRef.loadAddon(new LigaturesAddon());
          } catch (e) {
            console.warn('Failed to load ligatures addon:', e);
          }
        }

        // Load progress addon for ConEmu OSC 9;4 sequence support
        if (onProgress) {
          const progressAddon = new ProgressAddon();
          termRef.loadAddon(progressAddon);
          progressAddon.onChange(onProgress);
        }

        // Resize notification
        if (enableResizeNotify) {
          let prevSize: {cols: number; rows: number} | undefined;
          onResizeDisposable = termRef.onResize(size => {
            if (isEqual(prevSize, size)) return;
            ptyIpc.resize(id, size.cols, size.rows);
            prevSize = size;
          });
        }

        // Fit after renderer is ready
        try {
          if (canResize()) {
            fitRef?.fit();
          }
          if (enableResizeNotify && termRef) {
            ptyIpc.resize(id, termRef.cols, termRef.rows);
          }
          lineNumbersAddonRef.current?.refresh();
        } catch (e) {
          console.warn('Failed to fit terminal:', e);
        }

        // PTY write
        if (enablePtyWrite) {
          onDataDisposable = termRef.onData(data => {
            if (isEmpty(data)) return;
            if (data === '\x03') {
              decorationAddonRef.current?.commandStore.notifyInterrupt();
            }
            ptyIpc.write(id, data);
          });
        }

        const fc = new FlowControl(
          (chunk, cb) => termRef?.write(outputColor ? parseTerminalColors(chunk) : chunk, cb),
          {enabled: flowControlEnabledRef.current},
        );
        flowControlRef.current = fc;

        // Create API
        apiRef.current = {
          terminal: termRef,
          fitAddon: fitRef,
          shellIntegrationAddon: shellIntegrationAddonRef.current || undefined,
          decorationAddon: decorationAddonRef.current || undefined,
          commandDetectionStore: decorationAddonRef.current?.commandStore || undefined,
          termStickers: termStickersRef.current || undefined,
          clear: () => {
            fc.reset();
            termRef?.clear();
            decorationAddonRef.current?.commandStore.clear();
            termStickersRef.current?.clear();
            ptyIpc.clear(id);
          },
          reset: () => {
            fc.reset();
            termRef?.reset();
            decorationAddonRef.current?.commandStore.clear();
            termStickersRef.current?.clear();
          },
          getSelection: () => termRef?.getSelection() || '',
          clearSelection: () => termRef?.clearSelection(),
          write: (data: string) => fc.write(data),
          fit: () => {
            try {
              if (canResize()) fitRef?.fit();
            } catch (e) {
              console.warn('Failed to fit terminal:', e);
            }
          },
        };

        onReady?.(apiRef.current);
      });
    };

    const font = new FontFaceObserver(FONT_FAMILY);
    font
      .load(null, fontLoadTimeout)
      .then(() => loadTerminal(FONT_FAMILY))
      .catch(() => {
        void loadTerminal();
        topToast.warning(t('terminal.fontLoadFailed', 'Terminal font failed to load. Using fallback.'));
      });

    // Resize handler
    let resizeTimeoutId: NodeJS.Timeout;
    const handleResize = () => {
      clearTimeout(resizeTimeoutId);
      resizeTimeoutId = setTimeout(() => {
        if (!terminal.current || !fitAddon.current) return;
        if (canResize()) {
          try {
            fitAddon.current.fit();
          } catch (e) {
            console.warn('Failed to fit terminal on resize:', e);
          }
        }
      }, resizeDelay);
    };

    window.addEventListener('resize', handleResize);

    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(terminalContainer);

    return () => {
      destroyed = true;
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      clearTimeout(resizeTimeoutId);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      onResizeDisposable?.dispose();
      onDataDisposable?.dispose();
      onCommandClickDisposable?.dispose();
      termStickersRef.current?.dispose();
      onScrollDisposable?.dispose();
      try {
        terminal.current?.dispose();
      } catch (e) {
        console.warn('Error disposing terminal:', e);
      }
      terminal.current = null;
      shellIntegrationAddonRef.current = null;
      decorationAddonRef.current = null;
      lineNumbersAddonRef.current = null;
      flowControlRef.current?.dispose();
      flowControlRef.current = null;
      richLinkifierAddonRef.current = null;
      termStickersRef.current = null;
      apiRef.current = null;
    };
  }, [id]);

  // Handle PTY data
  useEffect(() => {
    const offData = ptyIpc.onData((dataID, data) => {
      if (dataID === id) {
        apiRef.current?.write(data);
      }
    });

    return () => offData();
  }, [id]);

  // Update theme on dark mode change
  useEffect(() => {
    if (terminal.current) terminal.current.options.theme = getTheme(darkMode);
  }, [darkMode]);

  // Update font size
  useEffect(() => {
    if (terminal.current) {
      terminal.current.options.fontSize = fontSize;
      try {
        if (canResize()) fitAddon.current?.fit();
        lineNumbersAddonRef.current?.refresh();
      } catch (e) {
        console.warn('Failed to fit terminal on fontSize change:', e);
      }
    }
  }, [fontSize, canResize]);

  // Update scrollback
  useEffect(() => {
    if (terminal.current) terminal.current.options.scrollback = scrollBack;
  }, [scrollBack]);

  // Update cursor blink
  useEffect(() => {
    if (terminal.current) terminal.current.options.cursorBlink = blinkCursor;
  }, [blinkCursor]);

  // Update cursor style
  useEffect(() => {
    if (terminal.current) {
      terminal.current.options.cursorStyle = cursorStyle;
      terminal.current.options.cursorInactiveStyle = cursorInactiveStyle;
    }
  }, [cursorStyle, cursorInactiveStyle]);

  // Toggle command status gutter decorations
  useEffect(() => {
    commandStatusDotsRef.current = commandStatusDots;
    decorationAddonRef.current?.setEnabled(commandStatusDots);
  }, [commandStatusDots]);

  // Toggle terminal line numbers gutter
  useEffect(() => {
    lineNumbersRef.current = lineNumbers;
    lineNumbersAddonRef.current?.setEnabled(lineNumbers);
  }, [lineNumbers]);

  // Toggle flow control watermark throttling
  useEffect(() => {
    flowControlEnabledRef.current = flowControl;
    flowControlRef.current?.setEnabled(flowControl);
  }, [flowControl]);

  // Toggle rich path & URL linkifier
  useEffect(() => {
    richPathLinkifierRef.current = richPathLinkifier;
    richLinkifierAddonRef.current?.setEnabled(richPathLinkifier);
  }, [richPathLinkifier]);

  // Toggle scrollbar overview ruler width
  useEffect(() => {
    if (terminal.current) {
      terminal.current.options.overviewRuler = overviewRulerSearchHighlights ? {width: 14} : {width: 0};
    }
  }, [overviewRulerSearchHighlights]);

  // Toggle interactive link hover tooltip
  useEffect(() => {
    linkTooltipRef.current = linkTooltip;
  }, [linkTooltip]);

  return apiRef;
};
