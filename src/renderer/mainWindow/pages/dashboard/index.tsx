import {PatreonSupporter} from '@lynx_common/types';
import staticsIpc from '@lynx_shared/ipc/statics';
import {memo, useEffect, useState} from 'react';

import Page from '../Page';
import DashboardContent from './Contents';
import DashboardNavigation from './Navigation';

/**
 * The Dashboard page component.
 * Displays navigation and content sections.
 */
const DashboardPage = memo(() => {
  const [supporters, setSupporters] = useState<PatreonSupporter[]>([]);

  useEffect(() => {
    let mounted = true;
    staticsIpc.getPatrons().then(data => {
      if (mounted && data) {
        setSupporters(data);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <Page>
      <div className="flex size-full flex-row space-x-1 relative py-2">
        <DashboardNavigation showCredits={supporters.length > 0} />
        <DashboardContent supporters={supporters} />
      </div>
    </Page>
  );
});

DashboardPage.displayName = 'DashboardPage';

export default DashboardPage;
