import {XTermAPI} from '@lynx/components/XTermCore';
import {useHotkeysState} from '@lynx/redux/reducers/hotkeys';
import utilsIpc from '@lynx_shared/ipc/utils';
import {useTranslation} from '@lynx_shared/localization';
import {RefObject, useCallback, useEffect} from 'react';

import {topToast} from '../../../../layouts/ToastProviders';

export function useTerminalClipboard(xtermRef: RefObject<XTermAPI | null>) {
  const {t} = useTranslation();
  const copyPressed = useHotkeysState('copyPressed');

  const copySelection = useCallback(async () => {
    const selection = xtermRef.current?.getSelection();
    if (selection) {
      try {
        await navigator.clipboard.writeText(selection);
        topToast.success(t('common.copiedToClipboard', 'Copied to clipboard'));
        xtermRef.current?.clearSelection();
      } catch (e) {
        console.error('Failed to copy to clipboard:', e);
        topToast.warning(t('common.copyFail', 'Failed to copy. Please try again.'));
      }
    }
  }, [xtermRef, t]);

  const pasteFromClipboard = useCallback(async () => {
    const term = xtermRef.current?.terminal;
    if (!term) return;
    try {
      const filePaths = await utilsIpc.getClipboardFilePaths();
      if (filePaths) {
        term.paste(filePaths);
        return;
      }
      // Clipboard readText requires document focus - ignore NotAllowedError if unfocused
      const text = await navigator.clipboard.readText();
      if (text) term.paste(text);
    } catch {
      // Silently ignore - document may not be focused or clipboard permission denied
    }
  }, [xtermRef]);

  useEffect(() => {
    if (copyPressed) copySelection();
  }, [copyPressed, copySelection]);

  return {copySelection, pasteFromClipboard};
}
