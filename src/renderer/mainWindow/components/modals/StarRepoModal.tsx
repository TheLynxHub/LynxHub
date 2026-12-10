import {Button, Modal} from '@heroui/react';
import {SiGithub, SiPatreon} from '@icons-pack/react-simple-icons';
import {appActions, useAppState} from '@lynx/redux/reducers/app';
import {useUserState} from '@lynx/redux/reducers/user';
import {GITHUB_URL, PATREON_URL} from '@lynx_common/consts';
import storageIpc from '@lynx_shared/ipc/storage';
import userIpc from '@lynx_shared/ipc/user';
import {useTranslation} from '@lynx_shared/localization';
import {HandHeartIcon} from '@solar-icons/react/bold-duotone/hand-heart';
import {StarIcon} from '@solar-icons/react/bold-duotone/star';
import {useCallback, useState} from 'react';
import {useDispatch} from 'react-redux';

import TabModal from '../TabModal';

/**
 * Combined modal that invites active users to support LynxHub
 * by starring the GitHub repository or supporting on Patreon.
 */
export default function StarRepoModal() {
  const {t} = useTranslation();
  const showStarPromo = useAppState('showStarPromo');
  const dispatch = useDispatch();
  const userData = useUserState('userData');
  const isGitHubConnected = userData?.connectedProviders?.includes('github') || false;

  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleClose = useCallback(
    (dismissForever: boolean, starred = false) => {
      dispatch(appActions.setAppState({key: 'showStarPromo', value: false}));
      if (dismissForever || starred) {
        storageIpc.update('app', {hasSeenStarPromo: true});
      }
      if (starred) {
        storageIpc.update('app', {hasStarredRepo: true});
      }
      setTimeout(() => {
        setError(null);
        setSuccess(false);
        setIsPending(false);
      }, 300);
    },
    [dispatch],
  );

  const handleStar = useCallback(async () => {
    setIsPending(true);
    setError(null);
    try {
      const res = await userIpc.account.starGitHubRepo();
      if (res.success) {
        setSuccess(true);
        setTimeout(() => {
          handleClose(true, true);
        }, 1500);
      } else {
        setError(res.error || t('app.star.starFailed', 'Failed to star repository.'));
        setIsPending(false);
      }
    } catch {
      setError(t('common.unexpectedError', 'An unexpected error occurred.'));
      setIsPending(false);
    }
  }, [handleClose, t]);

  const handleManualStar = useCallback(() => {
    window.open(GITHUB_URL);
    handleClose(true, true);
  }, [handleClose]);

  const handlePatreonSupport = useCallback(() => {
    window.open(PATREON_URL);
    handleClose(true, false);
  }, [handleClose]);

  const githubAction = isGitHubConnected ? (
    <Button
      size="sm"
      variant="primary"
      onPress={handleStar}
      isDisabled={success}
      isPending={isPending}
      className="shrink-0 font-semibold cursor-pointer">
      {!isPending && <StarIcon className="size-4 shrink-0" />}
      {success ? t('app.star.thankYou', 'Starred!') : t('app.star.starOnGitHub', 'Star on GitHub')}
    </Button>
  ) : (
    <Button size="sm" variant="primary" onPress={handleManualStar} className="shrink-0 font-semibold cursor-pointer">
      <StarIcon className="size-4 shrink-0" />
      {t('app.star.starOnGitHub', 'Star on GitHub')}
    </Button>
  );

  return (
    <TabModal
      size="lg"
      isDismissable={false}
      isOpen={showStarPromo}
      onOpenChange={() => handleClose(false)}
      isKeyboardDismissDisabled>
      <Modal.Header>
        <Modal.Heading className="flex items-center gap-x-2 text-warning">
          <HandHeartIcon className="size-6 shrink-0" />
          <span>{t('app.support.title', 'Enjoying LynxHub?')}</span>
        </Modal.Heading>
      </Modal.Header>
      <Modal.Body className="space-y-3">
        <p className="text-sm leading-relaxed text-foreground select-none">
          {t(
            'app.support.body',
            'LynxHub is free and open-source. If it helps your workflow, consider starring the repository' +
              ' on GitHub or supporting ongoing development on Patreon.',
          )}
        </p>

        <div
          className={'flex items-center justify-between gap-3 bg-default/40 p-3.5 rounded-2xl border border-border/50'}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-warning/10 rounded-xl inline-flex shrink-0">
              <SiGithub className="size-5 text-foreground shrink-0" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h4 className="text-xs font-bold text-foreground">TheLynxHub/LynxHub</h4>
              <p className="text-[11px] text-muted leading-relaxed select-none">
                {t('app.star.freeNote', 'Starring is completely free and takes just a second.')}
              </p>
            </div>
          </div>
          {githubAction}
        </div>

        <div
          className={'flex items-center justify-between gap-3 bg-default/40 p-3.5 rounded-2xl border border-border/50'}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-LynxPurple/15 rounded-xl inline-flex shrink-0">
              <SiPatreon className="size-5 text-LynxPurple shrink-0" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h4 className="text-xs font-bold text-foreground">
                {t('app.support.patreonTitle', 'Support on Patreon')}
              </h4>
              <p className="text-[11px] text-muted leading-relaxed select-none">
                {t('app.support.patreonNote', 'Help keep LynxHub free, active, and independent.')}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onPress={handlePatreonSupport}
            className="shrink-0 font-semibold cursor-pointer">
            <HandHeartIcon className="size-4 shrink-0" />
            {t('app.support.becomePatron', 'Support')}
          </Button>
        </div>

        {error && (
          <div className="text-xs text-danger bg-danger/10 px-3 py-2 rounded-xl border border-danger/20 select-none">
            {error}
            <span className="block mt-1">
              <button onClick={handleManualStar} className="underline hover:text-danger font-semibold cursor-pointer">
                {t('app.star.starManually', 'Star it manually in the browser')}
              </button>
            </span>
          </div>
        )}

        {success && (
          <div
            className={
              'text-xs text-success bg-success/10 px-3 py-2 rounded-xl ' +
              'border border-success/20 select-none font-medium text-center'
            }>
            {t(
              'app.star.starSuccessMessage',
              'Repository starred successfully! Thank you so much for your support! ❤️',
            )}
          </div>
        )}
      </Modal.Body>
      <Modal.Footer className="flex items-center justify-between">
        <Button variant="ghost" isDisabled={isPending || success} onPress={() => handleClose(true)}>
          {t('app.support.dontShowAgain', "Don't show again")}
        </Button>
        <Button variant="tertiary" isDisabled={isPending || success} onPress={() => handleClose(false)}>
          {t('app.star.maybeLater', 'Maybe Later')}
        </Button>
      </Modal.Footer>
    </TabModal>
  );
}
