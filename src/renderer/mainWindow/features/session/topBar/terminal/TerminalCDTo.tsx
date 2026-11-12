import {Button, Chip, CloseButton, Header, Popover, ScrollShadow, Separator} from '@heroui/react';
import {useTabCwd} from '@lynx/redux/reducers/tabs';
import {terminalActions, useTerminalState} from '@lynx/redux/reducers/terminal';
import {AppDispatch} from '@lynx/redux/store';
import {isWin, terminalLineEnding} from '@lynx_common/utils';
import filesIpc from '@lynx_shared/ipc/files';
import ptyIpc from '@lynx_shared/ipc/pty';
import {useTranslation} from '@lynx_shared/localization';
import AddBreadcrumb_Renderer from '@lynx_shared/sentry/Breadcrumbs';
import {BroomIcon, FolderCheckIcon, FolderOpenIcon, MoveToFolderIcon} from '@solar-icons/react/bold-duotone';
import {isEmpty} from 'lodash-es';
import {memo, useCallback, useMemo, useState} from 'react';
import {useDispatch} from 'react-redux';

import LynxTooltip from '../../../../components/LynxTooltip';
import {topToast} from '../../../../layouts/ToastProviders';

type Props = {
  /**
   * The ID of the terminal/card.
   */
  id: string;
  /**
   * The ID of the tab.
   */
  tabId: string;
};

function isSamePath(a: string, b: string): boolean {
  if (!a || !b) return false;
  return isWin ? a.toLowerCase() === b.toLowerCase() : a === b;
}

/**
 * A button to change the terminal directory (cd) and display live CWD.
 */
const TerminalCDTo = memo(({id, tabId}: Props) => {
  const {t} = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const history = useTerminalState('cdHistory');
  const currentCwd = useTabCwd(tabId);
  const [isOpen, setIsOpen] = useState<boolean>(false);

  const cdTo = useCallback(
    (dir: string) => {
      setIsOpen(false);
      dispatch(terminalActions.addCdHistory(dir));

      AddBreadcrumb_Renderer('Terminal: CD to directory');
      ptyIpc.write(id, `cd "${dir}"${terminalLineEnding}`);
    },
    [dispatch, id],
  );

  const removeFromHistory = useCallback(
    (dir: string) => {
      const nextHistory = history.filter(item => !isSamePath(item, dir));
      dispatch(terminalActions.setTerminalState({key: 'cdHistory', value: nextHistory}));
      AddBreadcrumb_Renderer('Terminal: Remove item from CD history');
    },
    [dispatch, history],
  );

  const clearHistory = useCallback(() => {
    dispatch(terminalActions.setTerminalState({key: 'cdHistory', value: []}));
    AddBreadcrumb_Renderer('Terminal: Clear CD history');
  }, [dispatch]);

  const selectDir = useCallback(() => {
    setIsOpen(false);
    AddBreadcrumb_Renderer('Terminal: Choose CD directory dialog');
    filesIpc
      .openDlg({properties: ['openDirectory']})
      .then(dir => {
        if (dir) {
          cdTo(dir);
        } else {
          topToast.warning(t('topBar.cdTo.noDirSelected', 'No directory selected'));
        }
      })
      .catch(e => {
        console.error(e);
        topToast.danger(t('topBar.cdTo.errorOpening', 'Error opening directory'));
      });
  }, [cdTo, t]);

  const tooltipContent = useMemo(
    () =>
      currentCwd ? (
        <span className="flex max-w-xs flex-col gap-0.5">
          <span>{t('topBar.cdTo.tooltip', 'Change terminal directory (cd)')}</span>
          <span dir="ltr" className="truncate font-JetBrainsMono text-xs text-muted">
            {currentCwd}
          </span>
        </span>
      ) : (
        t('topBar.cdTo.tooltip', 'Change terminal directory (cd)')
      ),
    [currentCwd, t],
  );

  return (
    <Popover isOpen={isOpen} onOpenChange={setIsOpen}>
      <Popover.Trigger>
        <LynxTooltip delay={500} content={tooltipContent}>
          <Button size="sm" variant="ghost" aria-label={t('topBar.cdTo.aria', 'Change Directory')} isIconOnly>
            <MoveToFolderIcon className="size-3.5" />
          </Button>
        </LynxTooltip>
      </Popover.Trigger>
      <Popover.Content placement="bottom start">
        <Popover.Dialog className="w-[320px] py-3">
          <Popover.Heading className="mb-2 flex items-center justify-between">
            <Header>{t('topBar.cdTo.header', 'Change Directory')}</Header>
            {!isEmpty(history) && (
              <Button size="sm" variant="ghost" onPress={clearHistory} className="shrink-0 text-danger" isIconOnly>
                <BroomIcon className="size-3" />
              </Button>
            )}
          </Popover.Heading>

          {currentCwd && (
            <div
              className={
                'mb-2 flex items-center gap-1.5 rounded-lg border border-border ' + 'bg-surface-secondary px-2.5 py-1.5'
              }
              title={currentCwd}>
              <FolderCheckIcon className="size-3.5 shrink-0 text-accent" />
              <span dir="ltr" className="min-w-0 flex-1 truncate font-JetBrainsMono text-xs text-foreground">
                {currentCwd}
              </span>
              <Chip size="sm" variant="soft" color="accent" className="shrink-0">
                <Chip.Label>{t('topBar.cdTo.current', 'Current')}</Chip.Label>
              </Chip>
            </div>
          )}

          {/* Choose folder button */}
          <Button variant="ghost" onPress={selectDir} className="justify-start" fullWidth>
            <FolderOpenIcon className="size-3.5" />
            {t('topBar.cdTo.chooseFolder', 'Choose folder…')}
          </Button>

          <Separator className="my-2" />

          {/* History list */}
          {isEmpty(history) ? (
            <div className="flex flex-col items-center gap-1.5 py-6 text-center">
              <MoveToFolderIcon className="size-6 text-muted" />
              <p className="text-xs text-muted">{t('topBar.cdTo.noRecent', 'No recent directories')}</p>
            </div>
          ) : (
            <ScrollShadow className="flex max-h-50 flex-col">
              {history.map(item => {
                const isActive = isSamePath(item, currentCwd);
                return (
                  <Button key={item} variant="ghost" className="group" onPress={() => cdTo(item)} fullWidth>
                    {isActive ? (
                      <FolderCheckIcon className="size-3.5 shrink-0 text-accent" />
                    ) : (
                      <MoveToFolderIcon className="size-3.5 shrink-0 text-muted" />
                    )}
                    <div
                      className={
                        'min-w-0 flex-1 truncate text-left font-JetBrainsMono text-xs ' +
                        (isActive ? 'font-medium text-foreground' : 'text-semi-muted hover:text-foreground')
                      }
                      dir="ltr"
                      title={item}>
                      {item}
                    </div>
                    <CloseButton
                      onPress={() => removeFromHistory(item)}
                      className="opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                    />
                  </Button>
                );
              })}
            </ScrollShadow>
          )}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
});

TerminalCDTo.displayName = 'TerminalCDTo';

export default TerminalCDTo;
