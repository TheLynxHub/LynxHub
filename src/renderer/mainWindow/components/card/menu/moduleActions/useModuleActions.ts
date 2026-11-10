import {getCardMethod, useAllCardMethods, useGetCardActionsByID} from '@lynx/plugins/modules';
import {useInstalledCard} from '@lynx/utils/hooks';
import {CardActionContext, CardActionItem, CardModuleActions} from '@lynx_common/types/plugins/modules';
import applicationIpc from '@lynx_shared/ipc/application';
import filesIpc from '@lynx_shared/ipc/files';
import {useEffect, useMemo, useState} from 'react';

import {useCardStore} from '../../store';
import {resolveItemPath} from './actionExecutor';

export type NormalizedModuleActions = {
  hasActions: boolean;
  menuTitle: string;
  menuIcon?: string | any;
  items: CardActionItem[];
};

export const useModuleActions = (): NormalizedModuleActions => {
  const id = useCardStore(st => st.id);
  const title = useCardStore(st => st.title);
  const storeActions = useCardStore(st => st.actions);
  const loadedCardActions = useGetCardActionsByID(id);
  const allMethods = useAllCardMethods();
  const card = useInstalledCard(id);

  const methodActions = useMemo(() => getCardMethod(allMethods, id, 'actions'), [allMethods, id]);

  const getActionsFn = useMemo(() => getCardMethod(allMethods, id, 'getActions'), [allMethods, id]);

  const [dynamicActions, setDynamicActions] = useState<CardModuleActions | undefined>(undefined);

  useEffect(() => {
    if (!getActionsFn) {
      setDynamicActions(undefined);
      return;
    }

    let isMounted = true;
    const ctx: CardActionContext = {
      cardId: id,
      cardTitle: title,
      cardDir: card?.dir,
      openPath: p => filesIpc.openPath(resolveItemPath(p, card?.dir)),
      openUrl: (url, inApp) => {
        if (!inApp) applicationIpc.send.openUrlDefaultBrowser(url);
      },
      runCommands: () => {},
      runScript: () => {},
      showToast: () => {},
    };

    Promise.resolve(getActionsFn(ctx))
      .then(res => {
        if (isMounted) setDynamicActions(res);
      })
      .catch(err => {
        console.error(`Error resolving dynamic actions for card "${title}":`, err);
      });

    return () => {
      isMounted = false;
    };
  }, [getActionsFn, id, title, card?.dir]);

  const rawActions = dynamicActions || storeActions || loadedCardActions || methodActions;

  return useMemo(() => {
    if (!rawActions) {
      return {hasActions: false, menuTitle: 'Actions', items: []};
    }

    if (Array.isArray(rawActions)) {
      if (rawActions.length === 0) {
        return {hasActions: false, menuTitle: 'Actions', items: []};
      }
      return {
        hasActions: true,
        menuTitle: 'Actions',
        items: rawActions,
      };
    }

    const items = rawActions.items || [];
    if (items.length === 0) {
      return {hasActions: false, menuTitle: rawActions.title || 'Actions', icon: rawActions.icon, items: []};
    }

    return {
      hasActions: true,
      menuTitle: rawActions.title || 'Actions',
      menuIcon: rawActions.icon,
      items,
    };
  }, [rawActions]);
};

export default useModuleActions;
