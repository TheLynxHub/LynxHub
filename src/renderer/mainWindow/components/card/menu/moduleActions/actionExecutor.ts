import {bottomToast} from '@lynx/layouts/ToastProviders';
import {cardsActions} from '@lynx/redux/reducers/cards';
import {tabsActions} from '@lynx/redux/reducers/tabs';
import {AppDispatch} from '@lynx/redux/store';
import {CardActionContext, CardActionItem} from '@lynx_common/types/plugins/modules';
import applicationIpc from '@lynx_shared/ipc/application';
import browserIpc from '@lynx_shared/ipc/browser';
import filesIpc from '@lynx_shared/ipc/files';
import {t} from '@lynx_shared/localization';
import AddBreadcrumb_Renderer from '@lynx_shared/sentry/Breadcrumbs';

export type ExecuteContext = {
  cardId: string;
  cardTitle: string;
  cardDir?: string;
  dispatch: AppDispatch;
  activeTab: string;
  setMenuIsOpen: (isOpen: boolean) => void;
};

function isAbsolutePath(p: string): boolean {
  return /^[a-zA-Z]:[\\/]/.test(p) || p.startsWith('/') || p.startsWith('\\\\');
}

export function resolveItemPath(relativePath: string, baseDir?: string): string {
  if (!relativePath) return baseDir || '';
  if (isAbsolutePath(relativePath) || !baseDir) return relativePath;

  const sep = baseDir.includes('\\') ? '\\' : '/';
  const cleanRel = relativePath.replace(/^[/\\]+/, '');
  return `${baseDir}${sep}${cleanRel}`;
}

export async function executeCardAction(action: CardActionItem, ctx: ExecuteContext): Promise<void> {
  const requiresInstall =
    action.requiresInstall ??
    Boolean(action.script || action.commands || action.path || action.type === 'script' || action.type === 'command');

  if (requiresInstall && !ctx.cardDir) {
    bottomToast.warning(t('card.actions.notInstalled', 'Card Not Installed'), {
      description: t('card.actions.notInstalledDesc', 'Please install {title} to run this action.', {
        title: ctx.cardTitle,
      }),
    });
    return;
  }

  const runCommandsInApp = (cmds: string | string[], options?: {dir?: string; title?: string}) => {
    const targetDir = options?.dir || action.dir || ctx.cardDir;
    const newTabId = `tab_${Date.now()}`;
    ctx.dispatch(
      tabsActions.addTab({
        id: newTabId,
        title: options?.title || action.title || t('common.terminal', 'Terminal'),
        pageID: 'terminal',
        isTerminal: true,
        isLoading: false,
        favIcon: {show: false, url: ''},
      }),
    );
    ctx.dispatch(
      cardsActions.addRunningTerminal({
        tabId: newTabId,
        dir: targetDir,
        commands: cmds,
      }),
    );
  };

  const runScriptInApp = (script: string, options?: {dir?: string; title?: string}) => {
    const targetDir = options?.dir || action.dir || ctx.cardDir;
    const newTabId = `tab_${Date.now()}`;
    ctx.dispatch(
      tabsActions.addTab({
        id: newTabId,
        title: options?.title || action.title || t('card.actions.defaultScriptTitle', 'Script'),
        pageID: 'terminal',
        isTerminal: true,
        isLoading: false,
        favIcon: {show: false, url: ''},
      }),
    );
    ctx.dispatch(
      cardsActions.addRunningTerminal({
        tabId: newTabId,
        dir: targetDir,
        script,
      }),
    );
  };

  const openUrl = (url: string, inApp = action.target === 'appBrowser') => {
    if (inApp) {
      const newTabId = `tab_${Date.now()}`;
      ctx.dispatch(
        tabsActions.addTab({
          id: newTabId,
          title: action.title || t('common.browser', 'Browser'),
          pageID: 'browser',
          isTerminal: false,
          isLoading: false,
          favIcon: {show: false, url: ''},
        }),
      );
      ctx.dispatch(
        cardsActions.addRunningEmpty({
          tabId: newTabId,
          type: 'browser',
        }),
      );
      browserIpc.send.loadURL(`${newTabId}_browser`, url);
    } else {
      applicationIpc.send.openUrlDefaultBrowser(url);
    }
  };

  const openPath = (p: string) => {
    const target = resolveItemPath(p, ctx.cardDir);
    filesIpc.openPath(target);
  };

  const showToast = (message: string, type: 'default' | 'success' | 'warning' | 'danger' = 'default') => {
    if (type === 'danger') bottomToast.danger(action.title, {description: message});
    else if (type === 'warning') bottomToast.warning(action.title, {description: message});
    else if (type === 'success') bottomToast.success(action.title, {description: message});
    else bottomToast.info(action.title, {description: message});
  };

  const actionContext: CardActionContext = {
    cardId: ctx.cardId,
    cardTitle: ctx.cardTitle,
    cardDir: ctx.cardDir,
    openPath,
    openUrl,
    runCommands: runCommandsInApp,
    runScript: runScriptInApp,
    showToast,
  };

  AddBreadcrumb_Renderer(`Module Action Executed: "${action.title}" on card "${ctx.cardTitle}"`);

  try {
    if (action.onPress) {
      await action.onPress(actionContext);
    } else if (action.script || action.type === 'script') {
      runScriptInApp(action.script!);
    } else if (action.commands || action.type === 'command' || action.type === 'terminal') {
      runCommandsInApp(action.commands!);
    } else if (action.path || action.type === 'openPath' || action.type === 'folder' || action.type === 'file') {
      openPath(action.path!);
    } else if (action.url || action.type === 'link' || action.type === 'browser') {
      openUrl(action.url!);
    }
  } catch (error: any) {
    console.error(`Error executing card action "${action.title}":`, error);
    bottomToast.danger(t('card.actions.actionFailed', 'Action Failed'), {
      description: error?.message || String(error),
    });
  } finally {
    ctx.setMenuIsOpen(false);
  }
}
