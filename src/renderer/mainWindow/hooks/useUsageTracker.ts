import {appActions, useAppState} from '@lynx/redux/reducers/app';
import {useUserState} from '@lynx/redux/reducers/user';
import storageIpc from '@lynx_shared/ipc/storage';
import userIpc from '@lynx_shared/ipc/user';
import {useEffect, useRef} from 'react';
import {useDispatch} from 'react-redux';

/**
 * Hook to track user active usage days and duration.
 * Triggers the GitHub star promo modal (3 days & 3 hours or 10 active days) under appropriate conditions.
 * Ensures mutual exclusivity, cooldown spacing, and support for non-GitHub connected users.
 */
export default function useUsageTracker() {
  const dispatch = useDispatch();
  const userData = useUserState('userData');
  const isGitHubConnected = userData?.connectedProviders?.includes('github') || false;

  const showStarPromo = useAppState('showStarPromo');
  const isAnyPromoOpenRef = useRef(showStarPromo);

  useEffect(() => {
    isAnyPromoOpenRef.current = showStarPromo;
  }, [showStarPromo]);

  useEffect(() => {
    // Generate today's date string in local YYYY-MM-DD format
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const todayStr = `${year}-${month}-${day}`;

    const checkAndTriggerPromos = (
      activeDays: string[],
      totalUsageTime: number,
      hasSeenStarPromo: boolean,
      hasStarredRepo: boolean,
      lastPromoShownActiveDaysCount: number | undefined,
    ) => {
      if (isAnyPromoOpenRef.current || hasSeenStarPromo || hasStarredRepo) {
        return;
      }

      // 1st prompt: 3 active days & 3 hours (10800s) OR 10 active days
      const isFirstPrompt =
        lastPromoShownActiveDaysCount === undefined &&
        ((activeDays.length >= 3 && totalUsageTime >= 10800) || activeDays.length >= 10);

      // 2nd (final) reminder: 30+ active days after 1st prompt if user clicked "Maybe Later"
      const isFollowUpPrompt =
        lastPromoShownActiveDaysCount !== undefined && activeDays.length - lastPromoShownActiveDaysCount >= 30;

      if (!isFirstPrompt && !isFollowUpPrompt) {
        return;
      }

      const triggerPromo = () => {
        dispatch(appActions.setAppState({key: 'showStarPromo', value: true}));
        storageIpc.update('app', {
          lastPromoShownActiveDaysCount: activeDays.length,
          ...(isFollowUpPrompt ? {hasSeenStarPromo: true} : {}),
        });
      };

      if (isGitHubConnected) {
        // Double check with GitHub API first if they have starred it
        userIpc.account.checkGitHubStar().then(res => {
          if (res.starred) {
            storageIpc.update('app', {hasStarredRepo: true});
          } else {
            triggerPromo();
          }
        });
      } else {
        triggerPromo();
      }
    };

    // Initialize/check usage stats on mount
    storageIpc.get('app').then(appData => {
      const activeDays = appData.activeDays || [];
      const totalUsageTime = appData.totalUsageTime || 0;
      const hasSeenStarPromo = appData.hasSeenStarPromo || false;
      const hasStarredRepo = appData.hasStarredRepo || false;
      const lastPromoShownActiveDaysCount = appData.lastPromoShownActiveDaysCount;

      const updatedActiveDays = [...activeDays];
      if (!updatedActiveDays.includes(todayStr)) {
        updatedActiveDays.push(todayStr);
        storageIpc.update('app', {activeDays: updatedActiveDays});
      }

      checkAndTriggerPromos(
        updatedActiveDays,
        totalUsageTime,
        hasSeenStarPromo,
        hasStarredRepo,
        lastPromoShownActiveDaysCount,
      );
    });

    // Set up active usage timer to increment totalUsageTime every 60 seconds
    const interval = setInterval(() => {
      storageIpc.get('app').then(appData => {
        const activeDays = appData.activeDays || [];
        const totalUsageTime = appData.totalUsageTime || 0;
        const hasSeenStarPromo = appData.hasSeenStarPromo || false;
        const hasStarredRepo = appData.hasStarredRepo || false;
        const lastPromoShownActiveDaysCount = appData.lastPromoShownActiveDaysCount;

        const updatedActiveDays = [...activeDays];
        if (!updatedActiveDays.includes(todayStr)) {
          updatedActiveDays.push(todayStr);
        }

        const newTotalUsageTime = totalUsageTime + 60;

        storageIpc.update('app', {
          totalUsageTime: newTotalUsageTime,
          activeDays: updatedActiveDays,
        });

        checkAndTriggerPromos(
          updatedActiveDays,
          newTotalUsageTime,
          hasSeenStarPromo,
          hasStarredRepo,
          lastPromoShownActiveDaysCount,
        );
      });
    }, 60000);

    return () => clearInterval(interval);
  }, [dispatch, isGitHubConnected]);
}
