import {LYNXHUB_WEBSITE} from '@lynx_common/consts';
import {UserAccountData} from '@lynx_common/types';
import {isDev, toMs} from '@lynx_common/utils';
import {applicationIpc} from '@lynx_main/ipc/application';
import {userIpc} from '@lynx_main/ipc/user';
import classHolder from '@lynx_main/managers/classHolder';
import axios from 'axios';
import {app, ipcMain, shell} from 'electron';
import {autoUpdater} from 'electron-updater';

import {deleteCachedUser, deleteTokens, getCachedUser, getTokens, saveCachedUser, saveTokens} from './token';

// Constants
export const AUTH_LOGIN_KEY = isDev() ? 'LynxHub-Dev-Auth-Login-User' : 'LynxHub-Auth-Login-User';
const UPDATE_CHECK_COOLDOWN = toMs(15, 'minutes');
let lastUpdateCheckTime = 0;

// Pending login promise resolvers
let pendingLoginResolve: ((value: UserAccountData) => void) | null = null;
let pendingLoginReject: ((err: any) => void) | null = null;

/**
 * Handles custom protocol deep links (e.g. lynxhub://auth?token=...)
 */
export async function handleDeepLink(url: string) {
  try {
    if (!app.isReady()) {
      await app.whenReady();
    }
    const parsedUrl = new URL(url);
    if (parsedUrl.hostname === 'auth') {
      const token = parsedUrl.searchParams.get('token');
      if (token) {
        await processTokenLogin(token);
      }
    }
  } catch (error) {
    console.error('Error handling deep link:', error);
  }
}

/**
 * Verify token and complete authentication
 */
async function processTokenLogin(token: string) {
  try {
    const userData = await verifyTokenWithWebsite(token);

    // Save token and cached user profile
    await saveTokens(AUTH_LOGIN_KEY, token);
    await saveCachedUser(AUTH_LOGIN_KEY, userData);

    // Check for public updates and notify renderer
    checkForAppUpdate(true);
    userIpc.account.send.onUserDataChange(userData);

    if (pendingLoginResolve) {
      pendingLoginResolve(userData);
      pendingLoginResolve = null;
      pendingLoginReject = null;
    }
  } catch (error) {
    console.error('Failed to complete login via token:', axios.isAxiosError(error) ? error.message : error);
    if (pendingLoginReject) {
      pendingLoginReject(error);
      pendingLoginResolve = null;
      pendingLoginReject = null;
    }
  }
}

/**
 * Verifies the token with the website's API and returns user data.
 */
async function verifyTokenWithWebsite(token: string): Promise<UserAccountData> {
  const response = await axios.get(`${LYNXHUB_WEBSITE}/api/user/session`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    timeout: 10000,
  });

  const user = response.data;

  return {
    name: user.name,
    imageUrl: user.imageUrl,
    connectedProviders: user.connectedProviders || [],
  };
}

/**
 * Checks if the user is already logged in by verifying the stored token.
 */
export async function checkExistingLogin(): Promise<{
  isLoggedIn: boolean;
  userData?: UserAccountData;
  isOffline?: boolean;
}> {
  const token = await getTokens(AUTH_LOGIN_KEY);
  if (!token) {
    return {isLoggedIn: false};
  }

  try {
    const userData = await verifyTokenWithWebsite(token);
    await saveCachedUser(AUTH_LOGIN_KEY, userData);
    return {
      isLoggedIn: true,
      userData,
      isOffline: false,
    };
  } catch (error) {
    if (axios.isAxiosError(error) && (error.response?.status === 401 || error.response?.status === 403)) {
      console.warn('Stored token is invalid or expired. Logging out.');
      await deleteTokens(AUTH_LOGIN_KEY);
      await deleteCachedUser(AUTH_LOGIN_KEY);
      return {isLoggedIn: false};
    }

    // Network error / Offline / Timeout
    console.warn(
      'Failed to verify token with website (network/server issue), falling back to cached profile:',
      error instanceof Error ? error.message : error,
    );
    const cachedUser = await getCachedUser(AUTH_LOGIN_KEY);

    if (cachedUser) {
      return {
        isLoggedIn: true,
        userData: cachedUser,
        isOffline: true,
      };
    }

    // Token exists but no cached profile yet -> keep logged in with fallback
    return {
      isLoggedIn: true,
      userData: {
        name: 'Logged-in User',
        imageUrl: '',
        connectedProviders: [],
      },
      isOffline: true,
    };
  }
}

/**
 * Configures the auto-updater for public GitHub releases and checks for updates.
 */
function checkForAppUpdate(force: boolean = false) {
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: 'TheLynxHub',
    repo: 'LynxHub',
    private: false,
  });

  const now = Date.now();
  if (force || now - lastUpdateCheckTime >= UPDATE_CHECK_COOLDOWN) {
    lastUpdateCheckTime = now;
    autoUpdater.checkForUpdates().catch(e => {
      console.warn('autoUpdater.checkForUpdates failed:', e?.message || e);
    });
  }
}

/**
 * Sets up IPC listeners for Account authentication (which redirects to website auth).
 */
export default function Auth() {
  userIpc.account.handle.getInfo(async () => {
    try {
      const existingLogin = await checkExistingLogin();

      if (existingLogin.isLoggedIn && existingLogin.userData) {
        if (!existingLogin.isOffline) {
          checkForAppUpdate(false);
        }
        return existingLogin.userData;
      } else {
        checkForAppUpdate(false);
        return null;
      }
    } catch (e) {
      console.info('Auth failed to get account info', e);
      return null;
    }
  });

  userIpc.account.handle.login(async () => {
    const authUrl = `${LYNXHUB_WEBSITE}/auth/app`;

    const {storageManager} = classHolder;
    if (storageManager.getData('app').openLinkExternal) {
      shell.openExternal(authUrl).catch(_e => {
        // console.error('Error on openExternal: ', _e);
      });
    } else {
      applicationIpc.send.onNewTab(authUrl);
    }

    return new Promise<UserAccountData>((resolve, reject) => {
      pendingLoginResolve = resolve;
      pendingLoginReject = reject;
    });
  });

  userIpc.account.handle.logout(async () => {
    try {
      await deleteTokens(AUTH_LOGIN_KEY);
      await deleteCachedUser(AUTH_LOGIN_KEY);
      checkForAppUpdate(true);
      userIpc.account.send.onUserDataChange(null);
      return;
    } catch (error) {
      await deleteTokens(AUTH_LOGIN_KEY);
      await deleteCachedUser(AUTH_LOGIN_KEY);
      checkForAppUpdate(true);
      userIpc.account.send.onUserDataChange(null);
      throw error;
    }
  });

  userIpc.account.handle.checkGitHubStar(async () => {
    try {
      const token = await getTokens(AUTH_LOGIN_KEY);
      if (!token) {
        return {connected: false, starred: false};
      }

      const response = await axios.get(`${LYNXHUB_WEBSITE}/api/github/star`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        timeout: 10000,
      });

      return response.data;
    } catch (e) {
      console.error('Error checking github star in main process:', e);
      return {connected: false, starred: false};
    }
  });

  userIpc.account.handle.starGitHubRepo(async () => {
    try {
      const token = await getTokens(AUTH_LOGIN_KEY);
      if (!token) {
        return {success: false, error: 'Not logged in'};
      }

      const response = await axios.post(
        `${LYNXHUB_WEBSITE}/api/github/star`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          timeout: 10000,
        },
      );

      return response.data;
    } catch (e) {
      console.error('Error starring repository in main process:', e);
      return {
        success: false,
        error: axios.isAxiosError(e) && e.response?.data?.error ? e.response.data.error : 'Failed to star repository',
      };
    }
  });

  userIpc.account.handle.submitFeedback(async feedback => {
    try {
      const token = await getTokens(AUTH_LOGIN_KEY);
      if (!token) {
        return {success: false, error: 'Not logged in'};
      }

      const response = await axios.post(`${LYNXHUB_WEBSITE}/api/github/create-issue`, feedback, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        timeout: 15000,
      });

      return response.data;
    } catch (e) {
      console.error('Error submitting feedback in main process:', e);
      return {
        success: false,
        error: axios.isAxiosError(e) && e.response?.data?.error ? e.response.data.error : 'Failed to submit feedback',
      };
    }
  });

  // Handle user-initiated login cancellation
  ipcMain.removeAllListeners('patreon-cancel-process');
  ipcMain.on('patreon-cancel-process', () => {
    if (pendingLoginReject) {
      pendingLoginReject(new Error('OAuth process cancelled by user'));
      pendingLoginResolve = null;
      pendingLoginReject = null;
    }
  });
}
