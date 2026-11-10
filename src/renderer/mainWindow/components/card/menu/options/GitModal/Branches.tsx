import {Button, Key, Label, ListBox, Select, Spinner} from '@heroui/react';
import gitIpc from '@lynx_shared/ipc/git';
import {useTranslation} from '@lynx_shared/localization';
import {useCallback, useEffect, useState} from 'react';

import {topToast} from '../../../../../layouts/ToastProviders';

interface BranchesProps {
  dir: string;
  currentBranch: string;
  availableBranches: string[];
  refreshData: () => void;
}

export default function Branches({dir, availableBranches, currentBranch, refreshData}: BranchesProps) {
  const {t, direction} = useTranslation();
  const [loading, setLoading] = useState<boolean>(false);
  const [selectedBranch, setSelectedBranch] = useState<Key | null>(null);

  useEffect(() => {
    setSelectedBranch(currentBranch);
  }, [currentBranch]);

  const onSelectionChange = useCallback((key: Key | null) => {
    if (!key || typeof key === 'number') return;

    setSelectedBranch(key);
  }, []);

  const handleBranchChange = useCallback(async () => {
    if (!dir || !selectedBranch || selectedBranch === currentBranch) return;
    if (!selectedBranch || typeof selectedBranch === 'number') return;

    setLoading(true);
    try {
      await gitIpc.changeBranch(dir, selectedBranch);
      topToast.success(
        t('card.modals.git.switchBranchSuccess', 'Successfully switched to branch: {{branch}}', {
          branch: selectedBranch,
        }),
      );
      refreshData();
    } catch (err: any) {
      topToast.danger(
        t('card.modals.git.switchBranchFail', 'Failed to switch branch: {{error}}', {
          error: err.message || 'Unknown error',
        }),
      );
    } finally {
      setLoading(false);
    }
  }, [dir, selectedBranch, currentBranch, refreshData, t]);

  return (
    <div className="flex w-full items-end gap-x-4">
      <Select
        variant="secondary"
        value={selectedBranch}
        onChange={onSelectionChange}
        placeholder={t('card.modals.git.selectBranch', 'Select a branch')}
        fullWidth>
        <Label>{t('card.modals.git.branch', 'Branch')}</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox dir={direction}>
            {availableBranches.map(branch => (
              <ListBox.Item id={branch} key={branch} textValue={branch}>
                {branch}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>
      <Button
        variant="secondary"
        isPending={loading}
        className="shrink-0"
        onPress={handleBranchChange}
        isDisabled={!selectedBranch || selectedBranch === currentBranch}>
        {loading ? <Spinner size="sm" color="current" /> : t('card.modals.git.switchBranch', 'Switch Branch')}
      </Button>
    </div>
  );
}
