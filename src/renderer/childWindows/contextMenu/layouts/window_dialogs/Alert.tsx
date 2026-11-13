import {Button} from '@heroui/react';
import {useTranslation} from '@lynx_shared/localization';
import {Check, ShieldAlert} from 'lucide-react';
import {memo} from 'react';

import {useContextState} from '../../redux/reducer';
import {hideContextWindow, useFocus} from '../Shared';

/**
 * AlertWindow Component
 * Displays an alert message with an OK button.
 */
const AlertWindow = memo(function AlertWindow() {
  const {t} = useTranslation();
  const {message} = useContextState('alertWindow');
  const focusRef = useFocus();

  return (
    <div className="py-4 px-5 flex flex-col gap-y-3 draggable w-100">
      <div className="flex gap-x-2 mt-2 items-start">
        <ShieldAlert aria-hidden="true" className="size-8 text-danger" />
        <span role="alert" className="w-full">
          {message}
        </span>
      </div>

      <div className="flex justify-end">
        <Button
          ref={focusRef}
          className="notDraggable"
          onPress={hideContextWindow}
          aria-label={t('common.ok', 'OK')}
          autoFocus>
          <Check className="size-4" />
          {t('common.ok', 'OK')}
        </Button>
      </div>
    </div>
  );
});

export default AlertWindow;
