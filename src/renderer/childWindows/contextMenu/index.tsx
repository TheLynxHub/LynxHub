import '@lynx_shared/styles.css';

import HeroUIProvider from '@lynx_shared/HeroUIProvider';
import storageIpc from '@lynx_shared/ipc/storage';
import {initLocalization} from '@lynx_shared/localization';
import {createRoot} from 'react-dom/client';
import {Provider as ReduxProvider} from 'react-redux';

import ContextMenu from './App';
import {store} from './redux/store';

// Query initial storage settings and initialize localization for child window
storageIpc
  .get('app')
  .then(app => initLocalization(app?.language, app?.customFont))
  .catch(() => initLocalization());

// Initialize React application
const rootElement = document.getElementById('root');

if (rootElement) {
  createRoot(rootElement).render(
    <ReduxProvider store={store}>
      <HeroUIProvider>
        <ContextMenu />
      </HeroUIProvider>
    </ReduxProvider>,
  );
} else {
  console.error('Failed to find the root element');
}
