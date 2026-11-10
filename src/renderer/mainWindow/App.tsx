import Background from '@lynx/components/Background';
import AppHooks from '@lynx/hooks/index';
import MainContents from '@lynx/layouts/MainContents';
import TitleBar from '@lynx/layouts/titleBar';
import ExtensionHooks from '@lynx/plugins/extensions/Hooks';
import {useTranslation} from '@lynx_shared/localization';
import {I18nProvider} from 'react-aria-components';

import DragDropOverlay from './components/dragDrop';
import Modals from './components/modals';
import Initializer from './components/modals/welcome';
import ToastProviders from './layouts/ToastProviders';

/**
 * Root renderer application layout for the main window.
 */
export default function App() {
  const {locale} = useTranslation();

  return (
    <I18nProvider locale={locale}>
      <AppHooks />
      <Initializer />
      <ExtensionHooks />
      <Background />
      <TitleBar />
      <MainContents />
      <ToastProviders />
      <Modals />
      <DragDropOverlay />
    </I18nProvider>
  );
}
