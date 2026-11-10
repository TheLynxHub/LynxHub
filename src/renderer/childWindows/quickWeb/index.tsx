import '@lynx_shared/styles.css';

import HeroUIProvider from '@lynx_shared/HeroUIProvider';
import storageIpc from '@lynx_shared/ipc/storage';
import {initLocalization} from '@lynx_shared/localization';
import {createRoot} from 'react-dom/client';

import App from './App';

storageIpc
  .get('app')
  .then(app => initLocalization(app?.language, app?.customFont))
  .catch(() => initLocalization());

/**
 * Entry point for the Quick Web floating window.
 * Initializes the React application with the HeroUIProvider.
 */
createRoot(document.getElementById('root') as HTMLElement).render(
  <HeroUIProvider>
    <App />
  </HeroUIProvider>,
);
