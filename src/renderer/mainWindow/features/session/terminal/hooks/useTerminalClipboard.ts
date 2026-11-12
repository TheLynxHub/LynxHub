import {XTermAPI} from '@lynx/components/XTermCore';
import {useHotkeysState} from '@lynx/redux/reducers/hotkeys';
import utilsIpc from '@lynx_shared/ipc/utils';
import {useTranslation} from '@lynx_shared/localization';
import {SerializeAddon} from '@xterm/addon-serialize';
import {RefObject, useCallback, useEffect} from 'react';

import {topToast} from '../../../../layouts/ToastProviders';

export function useTerminalClipboard(xtermRef: RefObject<XTermAPI | null>, serializeAddon?: SerializeAddon) {
  const {t} = useTranslation();
  const copyPressed = useHotkeysState('copyPressed');

  const copySelection = useCallback(async () => {
    const selection = xtermRef.current?.getSelection();
    if (!selection) return;

    try {
      let wroteRich = false;
      if (serializeAddon && typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
        try {
          const html = serializeAddon.serializeAsHTML({includeGlobalBackground: true, onlySelection: true});
          if (html) {
            await navigator.clipboard.write([
              new ClipboardItem({
                'text/plain': new Blob([selection], {type: 'text/plain'}),
                'text/html': new Blob([html], {type: 'text/html'}),
              }),
            ]);
            wroteRich = true;
          }
        } catch {
          // Fall back to plain text if HTML serialization or ClipboardItem write fails
        }
      }

      if (!wroteRich) {
        await navigator.clipboard.writeText(selection);
      }

      topToast.success(t('common.copiedToClipboard', 'Copied to clipboard'));
      xtermRef.current?.clearSelection();
    } catch (e) {
      console.error('Failed to copy to clipboard:', e);
      topToast.warning(t('common.copyFail', 'Failed to copy. Please try again.'));
    }
  }, [xtermRef, serializeAddon, t]);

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
