import {EarthIcon} from '@solar-icons/react/bold-duotone/earth';
import {FileIcon} from '@solar-icons/react/bold-duotone/file';
import {FileTerminalIcon} from '@solar-icons/react/bold-duotone/file-terminal';
import {FolderIcon} from '@solar-icons/react/bold-duotone/folder';
import {FolderOpenIcon} from '@solar-icons/react/bold-duotone/folder-open';
import {LinkIcon} from '@solar-icons/react/bold-duotone/link';
import {PlayIcon} from '@solar-icons/react/bold-duotone/play';
import {ProgrammingIcon} from '@solar-icons/react/bold-duotone/programming';
import {WidgetIcon} from '@solar-icons/react/bold-duotone/widget';
import {isValidElement, ReactNode} from 'react';

import {CardActionItem} from '../../../../../../common/types/plugins/modules';

type Props = {
  icon?: string | ReactNode;
  action?: CardActionItem;
  className?: string;
};

export const ModuleActionIcon = ({icon, action, className = 'size-4'}: Props) => {
  if (isValidElement(icon)) return icon;

  const iconName = typeof icon === 'string' ? icon.toLowerCase() : undefined;

  switch (iconName) {
    case 'folder':
      return <FolderIcon className={className} />;
    case 'folder-open':
    case 'openfolder':
      return <FolderOpenIcon className={className} />;
    case 'terminal':
    case 'command':
    case 'cli':
      return <FileTerminalIcon className={className} />;
    case 'script':
    case 'code':
    case 'programming':
      return <ProgrammingIcon className={className} />;
    case 'file':
      return <FileIcon className={className} />;
    case 'link':
    case 'url':
      return <LinkIcon className={className} />;
    case 'browser':
    case 'earth':
    case 'globe':
      return <EarthIcon className={className} />;
    case 'play':
    case 'run':
      return <PlayIcon className={className} />;
    case 'widget':
    case 'actions':
    case 'tools':
      return <WidgetIcon className={className} />;
  }

  // Infer default icon from action type/properties if not provided
  if (action) {
    if (action.script || action.type === 'script') {
      return <ProgrammingIcon className={className} />;
    }
    if (action.commands || action.type === 'command' || action.type === 'terminal') {
      return <FileTerminalIcon className={className} />;
    }
    if (action.path || action.type === 'openPath' || action.type === 'folder' || action.type === 'file') {
      return <FolderOpenIcon className={className} />;
    }
    if (action.url || action.type === 'link' || action.type === 'browser') {
      return <LinkIcon className={className} />;
    }
    if (action.items || action.type === 'submenu') {
      return <WidgetIcon className={className} />;
    }
  }

  return <WidgetIcon className={className} />;
};

export default ModuleActionIcon;
