import {ProgressBar} from '@heroui/react';
import {UpdateDownloadProgress} from '@lynx_common/types';
import {formatSize} from '@lynx_common/utils';
import {useTranslation} from '@lynx_shared/localization';

import DescriptionGrid from '../../DescriptionGrid';

type Props = {progress: UpdateDownloadProgress | undefined};

/** Downloading update progress */
export default function Downloading({progress}: Props) {
  const {t} = useTranslation();
  return (
    <div className="flex flex-col gap-6 py-4">
      <ProgressBar
        size="lg"
        value={progress?.percent || 0}
        aria-label={t('app.update.downloadProgressAria', 'Downloading update')}>
        <ProgressBar.Output />
        <ProgressBar.Track>
          <ProgressBar.Fill />
        </ProgressBar.Track>
      </ProgressBar>

      <DescriptionGrid
        items={[
          {
            key: 'percentage',
            content: `${Math.floor(progress?.percent || 0)}%`,
            label: t('app.update.percentage', 'Percentage'),
          },
          {
            key: 'size',
            content: `${formatSize(progress?.transferred)} / ${formatSize(progress?.total)}`,
            label: t('app.update.size', 'Size'),
          },
          {key: 'speed', content: `${formatSize(progress?.bytesPerSecond)}/s`, label: t('app.update.speed', 'Speed')},
        ]}
        columns={3}
        itemClassName="bg-surface"
        className="bg-surface-secondary"
      />
    </div>
  );
}
