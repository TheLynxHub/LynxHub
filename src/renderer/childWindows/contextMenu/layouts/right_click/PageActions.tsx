import contextMenuIpc from '@lynx_shared/ipc/contextMenu';
import {useTranslation} from '@lynx_shared/localization';
import {CodeIcon} from '@solar-icons/react/bold-duotone';
import {memo} from 'react';

import {ActionButton, createActionHandler} from './Utils';

type PageActionsProps = {
  id: number;
  x: number;
  y: number;
};

/**
 * Component that renders page-level actions in the context menu.
 * Currently allows inspecting the element at the given coordinates.
 */
const PageActions = memo(function PageActions({id, x, y}: PageActionsProps) {
  const {t} = useTranslation();

  return (
    <ActionButton
      onPress={createActionHandler(() => {
        contextMenuIpc.send.rightClickItems.inspectElement(id, x, y);
      })}
      icon={<CodeIcon className="size-4" />}
      title={t('contextMenu.inspectElement', 'Inspect Element')}
    />
  );
});

export default PageActions;
