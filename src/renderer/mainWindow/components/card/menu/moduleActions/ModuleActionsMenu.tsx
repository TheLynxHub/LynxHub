import {Description, Dropdown, Label, Separator} from '@heroui/react';
import {useTabsState} from '@lynx/redux/reducers/tabs';
import {AppDispatch} from '@lynx/redux/store';
import {useInstalledCard} from '@lynx/utils/hooks';
import {CardActionContext, CardActionItem} from '@lynx_common/types/plugins/modules';
import applicationIpc from '@lynx_shared/ipc/application';
import filesIpc from '@lynx_shared/ipc/files';
import {memo, useMemo} from 'react';
import {useDispatch} from 'react-redux';

import {useCardStore} from '../../store';
import {executeCardAction, ExecuteContext, resolveItemPath} from './actionExecutor';
import ModuleActionIcon from './ModuleActionIcon';
import useModuleActions from './useModuleActions';

type SubmenuProps = {
  items: CardActionItem[];
  title: string;
  icon?: string | any;
};

const ActionItem = memo(({item, executeCtx}: {item: CardActionItem; executeCtx: ExecuteContext}) => {
  const card = useInstalledCard(executeCtx.cardId);

  const actionCtx: CardActionContext = useMemo(
    () => ({
      cardId: executeCtx.cardId,
      cardTitle: executeCtx.cardTitle,
      cardDir: card?.dir,
      openPath: p => filesIpc.openPath(resolveItemPath(p, card?.dir)),
      openUrl: (url, inApp) => {
        if (!inApp) applicationIpc.send.openUrlDefaultBrowser(url);
      },
      runCommands: () => {},
      runScript: () => {},
      showToast: () => {},
    }),
    [executeCtx.cardId, executeCtx.cardTitle, card?.dir],
  );

  const isHidden = typeof item.hidden === 'function' ? item.hidden(actionCtx) : Boolean(item.hidden);
  if (isHidden) return null;

  // Handle nested submenu
  if (item.items && item.items.length > 0) {
    return (
      <Dropdown.SubmenuTrigger>
        <Dropdown.Item key={item.id || item.title}>
          <ModuleActionIcon action={item} icon={item.icon} className="size-4" />
          <span className="flex-1">{item.title}</span>
          <Dropdown.SubmenuIndicator />
        </Dropdown.Item>
        <Dropdown.Popover className="min-h-fit">
          <Dropdown.Menu aria-label={item.title}>
            {item.items.map((nested, idx) => (
              <ActionItem item={nested} executeCtx={executeCtx} key={nested.id || nested.title || idx} />
            ))}
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown.SubmenuTrigger>
    );
  }

  const requiresInstall =
    item.requiresInstall ??
    Boolean(item.script || item.commands || item.path || item.type === 'script' || item.type === 'command');

  const isDisabled =
    (typeof item.disabled === 'function' ? item.disabled(actionCtx) : Boolean(item.disabled)) ||
    (requiresInstall && !card?.dir);

  return (
    <Dropdown.Item
      isDisabled={isDisabled}
      key={item.id || item.title}
      onPress={() => executeCardAction(item, executeCtx)}>
      <ModuleActionIcon action={item} icon={item.icon} className="size-4" />
      {item.description ? (
        <div className="flex flex-col">
          <Label>{item.title}</Label>
          <Description className="text-xs text-muted">{item.description}</Description>
        </div>
      ) : (
        <span>{item.title}</span>
      )}
    </Dropdown.Item>
  );
});

export const ModuleActionSubmenu = memo(({items, title, icon}: SubmenuProps) => {
  const cardId = useCardStore(st => st.id);
  const cardTitle = useCardStore(st => st.title);
  const setMenuIsOpen = useCardStore(st => st.setMenuIsOpen);
  const card = useInstalledCard(cardId);
  const activeTab = useTabsState('activeTab');
  const dispatch = useDispatch<AppDispatch>();

  const executeCtx: ExecuteContext = useMemo(
    () => ({
      cardId,
      cardTitle,
      cardDir: card?.dir,
      dispatch,
      activeTab,
      setMenuIsOpen,
    }),
    [cardId, cardTitle, card?.dir, dispatch, activeTab, setMenuIsOpen],
  );

  return (
    <Dropdown.SubmenuTrigger>
      <Dropdown.Item key="module_actions_menu_trigger">
        <ModuleActionIcon icon={icon} className="size-4" />
        <span className="flex-1">{title}</span>
        <Dropdown.SubmenuIndicator />
      </Dropdown.Item>
      <Dropdown.Popover className="min-h-fit">
        <Dropdown.Menu aria-label={title}>
          {items.map((item, idx) => (
            <ActionItem item={item} executeCtx={executeCtx} key={item.id || item.title || idx} />
          ))}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.SubmenuTrigger>
  );
});

export const ModuleActionsSection = memo(() => {
  const {hasActions, menuTitle, menuIcon, items} = useModuleActions();

  if (!hasActions || items.length === 0) return null;

  return (
    <>
      <Separator className="bg-surface-secondary/70" />
      <Dropdown.Section key="module_actions_section">
        <ModuleActionSubmenu items={items} icon={menuIcon} title={menuTitle} />
      </Dropdown.Section>
    </>
  );
});

export default ModuleActionsSection;
