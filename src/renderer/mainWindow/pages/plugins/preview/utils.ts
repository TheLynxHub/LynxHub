import {ChipProps} from '@heroui/react';
import {SubscribeStages} from '@lynx_common/types';
import {t} from '@lynx_shared/localization';

/**
 * Returns a user-friendly name for a given subscription stage.
 */
export function getStageDisplayName(stage: SubscribeStages) {
  switch (stage) {
    case 'insider':
      return t('dashboard.insider', 'Insider');
    case 'early_access':
      return t('dashboard.earlyAccess', 'Early Access');
    default:
      return t('dashboard.public', 'Public');
  }
}

/**
 * Returns the appropriate color for a stage indicator chip.
 */
export function getStageColor(stage: SubscribeStages): ChipProps['color'] {
  switch (stage) {
    case 'insider':
      return 'accent';
    case 'early_access':
      return 'warning';
    default:
      return 'success';
  }
}
