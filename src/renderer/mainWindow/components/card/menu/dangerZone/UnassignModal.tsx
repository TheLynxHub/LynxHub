import {Button, ButtonGroup, Modal} from '@heroui/react';
import {storageUtilsIpc} from '@lynx_shared/ipc/storage';
import {useTranslation} from '@lynx_shared/localization';
import {ShieldCrossIcon} from '@solar-icons/react/bold-duotone';
import {memo, useCallback, useMemo} from 'react';

import {topToast} from '../../../../layouts/ToastProviders';
import {extensionsData} from '../../../../plugins/extensions/loader';
import TabModal from '../../../TabModal';
import {useCardStore} from '../../store';
import {CommonProps} from '../about/types';

const UnassignDialog = memo(({state}: CommonProps) => {
  const {t} = useTranslation();
  const id = useCardStore(st => st.id);

  const unassign = useCallback(
    (clearConfig: boolean) => {
      state.close();

      storageUtilsIpc.invoke
        .unassignCard(id, clearConfig)
        .then(() => {
          topToast.success(t('card.dangerZone.unassignSuccess', 'Unassigned successfully.'));
        })
        .catch(() => {
          topToast.danger(t('card.dangerZone.unassignError', 'An error occurred while unassigning.'));
        });
    },
    [state, id],
  );

  return (
    <TabModal size="lg" isOpen={state.isOpen}>
      <Modal.Header>
        <Modal.Heading className="flex items-center gap-x-2">
          <ShieldCrossIcon className="text-warning size-7" />
          <span className="text-warning">{t('card.dangerZone.unassignTitle', 'Confirm Unassign')}</span>
        </Modal.Heading>
      </Modal.Header>
      <Modal.Body>
        <span>
          {t(
            'card.dangerZone.unassignMessage',
            'This action will remove the AI interface from LynxHub and all files and data will remain on disk.',
          )}
        </span>
        <span className="font-semibold">{t('card.dangerZone.areYouSure', 'Are you sure you want to proceed?')}</span>
      </Modal.Body>
      <Modal.Footer>
        <ButtonGroup size="sm" fullWidth>
          <Button variant="primary" onPress={state.close}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button variant="danger-soft" onPress={() => unassign(false)}>
            {t('card.dangerZone.unassign', 'Unassign')}
          </Button>
          <Button variant="danger" onPress={() => unassign(true)}>
            {t('card.dangerZone.unassignAndClear', 'Unassign & Clear Configs')}
          </Button>
        </ButtonGroup>
      </Modal.Footer>
    </TabModal>
  );
});

const UnassignModal = ({state}: CommonProps) => {
  const Unassign = useMemo(() => extensionsData.replaceModals.unassignCard, []);

  if (!state.isOpen) return null;

  return Unassign ? <Unassign /> : <UnassignDialog state={state} />;
};

export default UnassignModal;
