import {applicationIpc} from '@lynx_main/ipc/application';
import classHolder from '@lynx_main/managers/classHolder';
import {BrowserWindow, screen, Session} from 'electron';

export interface ExtensionPopupAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OpenPopupOptions {
  extensionId: string;
  popupUrl: string;
  anchor: ExtensionPopupAnchor;
  parentWindow: BrowserWindow;
  session: Session;
  inspect?: boolean;
  onConsoleError?: (level: 'error' | 'warning' | 'log', message: string, source?: string, line?: number) => void;
}

const MIN_WIDTH = 25;
const MIN_HEIGHT = 25;
const MAX_WIDTH = 800;
const MAX_HEIGHT = 600;
const DEFAULT_WIDTH = 360;
const DEFAULT_HEIGHT = 480;
const ANCHOR_GAP = 6;

/**
 * Manages the frameless child BrowserWindow hosting a Chrome/Edge extension's action popup.
 * Uses the extension's persistent session with sandbox + contextIsolation enabled and
 * auto-resizes via Chromium's preferred-size-changed event.
 */
export default class ExtensionPopupManager {
  private popupWindow: BrowserWindow | null = null;
  private openExtensionId: string | null = null;
  private currentParent: BrowserWindow | null = null;
  private currentAnchor: ExtensionPopupAnchor | null = null;
  private preferredSizeReceived = false;
  private showFallbackTimer: NodeJS.Timeout | undefined;
  private boundParentClose = () => this.close();
  private onStateChanged?: (extensionId: string | null) => void;

  constructor(onStateChanged?: (extensionId: string | null) => void) {
    this.onStateChanged = onStateChanged;
  }

  public isOpen(): boolean {
    return Boolean(this.popupWindow && !this.popupWindow.isDestroyed());
  }

  public getOpenExtensionId(): string | null {
    return this.isOpen() ? this.openExtensionId : null;
  }

  public close(): void {
    if (this.showFallbackTimer) {
      clearTimeout(this.showFallbackTimer);
      this.showFallbackTimer = undefined;
    }

    if (this.currentParent && !this.currentParent.isDestroyed()) {
      this.currentParent.off('closed', this.boundParentClose);
      this.currentParent.off('hide', this.boundParentClose);
      this.currentParent.off('minimize', this.boundParentClose);
    }
    this.currentParent = null;
    this.currentAnchor = null;

    const win = this.popupWindow;
    const wasOpen = this.openExtensionId !== null;
    this.popupWindow = null;
    this.openExtensionId = null;
    this.preferredSizeReceived = false;

    if (win && !win.isDestroyed()) {
      try {
        if (!win.webContents.isDestroyed() && win.webContents.isDevToolsOpened()) {
          win.webContents.closeDevTools();
        }
        win.destroy();
      } catch {
        // Ignore destruction races
      }
    }

    if (wasOpen) {
      this.onStateChanged?.(null);
    }
  }

  /**
   * Opens an extension popup anchored below the toolbar icon.
   * Clicking the same extension while already open toggles it closed (unless inspect=true).
   */
  public async open(options: OpenPopupOptions): Promise<boolean> {
    const {extensionId, popupUrl, anchor, parentWindow, session, inspect = false, onConsoleError} = options;

    if (!parentWindow || parentWindow.isDestroyed()) {
      return false;
    }

    // Toggle closed when clicking the currently-open extension icon (unless explicitly inspecting)
    if (!inspect && this.isOpen() && this.openExtensionId === extensionId) {
      this.close();
      return false;
    }

    this.close();

    this.openExtensionId = extensionId;
    this.currentParent = parentWindow;
    this.currentAnchor = anchor;
    this.preferredSizeReceived = false;

    const initialBounds = this.computePopupBounds(DEFAULT_WIDTH, DEFAULT_HEIGHT);

    const popupWin = new BrowserWindow({
      parent: parentWindow,
      x: initialBounds.x,
      y: initialBounds.y,
      width: initialBounds.width,
      height: initialBounds.height,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      hasShadow: true,
      roundedCorners: true,
      show: false,
      backgroundColor: '#ffffff',
      webPreferences: {
        session,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInWorker: false,
        enablePreferredSizeMode: true,
      },
    });

    this.popupWindow = popupWin;
    this.onStateChanged?.(extensionId);

    parentWindow.once('closed', this.boundParentClose);
    parentWindow.once('hide', this.boundParentClose);
    parentWindow.once('minimize', this.boundParentClose);

    const wc = popupWin.webContents;

    // Route links opened from inside an extension popup into a new LynxHub browser tab
    wc.setWindowOpenHandler(({url, frameName}) => {
      // uBlock Origin's vAPI.closePopup() calls window.open('', '_self').close()
      if ((!url || url === 'about:blank') && frameName === '_self') {
        setImmediate(() => this.close());
        return {action: 'deny'};
      }
      if (url && !url.startsWith('javascript:')) {
        applicationIpc.send.onNewTab(url, false);
        const mainWindow = classHolder.appManager?.getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.focus();
        }
      }
      return {action: 'deny'};
    });

    classHolder.contextMenuManager?.listenForMenu(wc);

    if (onConsoleError) {
      wc.on('console-message', event => {
        const level = event.level === 'error' ? 'error' : event.level === 'warning' ? 'warning' : 'log';
        if (level === 'error' || level === 'warning') {
          onConsoleError(level, event.message, event.sourceId, event.lineNumber);
        }
      });
    }

    // Auto-resize popup cleanly via Chromium preferred size changes
    (wc as any).on('preferred-size-changed', (_event: unknown, size: {width: number; height: number}) => {
      if (this.popupWindow !== popupWin || popupWin.isDestroyed()) return;
      if (!size || size.width <= 0 || size.height <= 0) return;

      this.preferredSizeReceived = true;
      const clampedW = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.ceil(size.width)));
      const clampedH = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.ceil(size.height)));
      const nextBounds = this.computePopupBounds(clampedW, clampedH);
      popupWin.setBounds(nextBounds);

      if (!popupWin.isVisible()) {
        popupWin.show();
      }
    });

    wc.on('before-input-event', (_event, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape') {
        this.close();
      }
    });

    wc.on('did-finish-load', () => {
      if (this.popupWindow !== popupWin || popupWin.isDestroyed()) return;

      if (inspect && !wc.isDestroyed()) {
        wc.openDevTools({mode: 'detach'});
      }

      // Guarantee popup becomes visible even if the extension page never triggers preferred-size-changed
      this.showFallbackTimer = setTimeout(() => {
        if (this.popupWindow !== popupWin || popupWin.isDestroyed()) return;
        if (!this.preferredSizeReceived && !popupWin.isVisible()) {
          popupWin.show();
        }
      }, 150);
    });

    popupWin.on('blur', () => {
      if (this.popupWindow !== popupWin || popupWin.isDestroyed()) return;
      // Keep popup alive while its DevTools inspector is open
      if (!wc.isDestroyed() && wc.isDevToolsOpened()) return;
      // Keep popup alive if LynxHub's custom context menu opened on top of it
      if (classHolder.childWindowManager?.isShowing()) return;
      this.close();
    });

    wc.on('devtools-closed', () => {
      if (this.popupWindow !== popupWin || popupWin.isDestroyed()) return;
      if (!popupWin.isFocused()) {
        this.close();
      }
    });

    popupWin.on('closed', () => {
      if (this.popupWindow === popupWin) {
        this.close();
      }
    });

    try {
      await wc.loadURL(popupUrl);
      if (this.popupWindow === popupWin && !popupWin.isDestroyed() && !popupWin.isVisible() && inspect) {
        popupWin.show();
      }
      return true;
    } catch (error) {
      const err = error as {errno?: number; code?: string};
      if (err?.errno !== -3 && err?.code !== 'ERR_ABORTED') {
        console.warn(`[ExtensionPopupManager] Failed to load popup ${popupUrl}:`, error);
        if (this.popupWindow === popupWin) {
          this.close();
        }
        return false;
      }
      return true;
    }
  }

  public async inspectPopup(options: Omit<OpenPopupOptions, 'inspect'>): Promise<boolean> {
    return this.open({...options, inspect: true});
  }

  private computePopupBounds(width: number, height: number): Electron.Rectangle {
    const parent = this.currentParent;
    const anchor = this.currentAnchor;
    if (!parent || parent.isDestroyed() || !anchor) {
      return {x: 100, y: 100, width, height};
    }

    const contentBounds = parent.getContentBounds();
    const display = screen.getDisplayMatching(contentBounds);
    const workArea = display.workArea;

    // Align popup's right edge with the toolbar button's right edge, directly below it
    let x = Math.round(contentBounds.x + anchor.x + anchor.width - width);
    let y = Math.round(contentBounds.y + anchor.y + anchor.height + ANCHOR_GAP);

    // Flip above the anchor if it overflows the bottom of the display work area
    if (y + height > workArea.y + workArea.height) {
      const aboveY = Math.round(contentBounds.y + anchor.y - height - ANCHOR_GAP);
      if (aboveY >= workArea.y) {
        y = aboveY;
      }
    }

    // Clamp cleanly within display work area
    x = Math.max(workArea.x + 4, Math.min(x, workArea.x + workArea.width - width - 4));
    y = Math.max(workArea.y + 4, Math.min(y, workArea.y + workArea.height - height - 4));

    return {x, y, width, height};
  }
}
