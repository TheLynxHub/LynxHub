import {ScrollShadow} from '@heroui/react';
import {PatreonSupporter} from '@lynx_common/types';
import {memo} from 'react';

import {DashboardSections} from './Container';
import DashboardSkeleton from './SettingsContentSkeleton';
import {useDelayedShow} from './useDelayedShow';

/**
 * Main content area for the Dashboard page.
 * Handles lazy loading of sections.
 */
const DashboardContent = memo(({supporters}: {supporters: PatreonSupporter[]}) => {
  const showSections = useDelayedShow(300);

  return (
    <ScrollShadow className="size-full pl-1 pr-4 py-2">
      <div className="flex flex-col gap-y-4">
        {!showSections && <DashboardSkeleton />}
        {showSections && <DashboardSections supporters={supporters} />}
      </div>
    </ScrollShadow>
  );
});

DashboardContent.displayName = 'DashboardContent';

export default DashboardContent;
