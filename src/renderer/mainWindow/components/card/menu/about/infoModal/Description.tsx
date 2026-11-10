import {Button, Link, Spinner} from '@heroui/react';
import {CardInfoDescriptions, CardInfoDescriptions_Items} from '@lynx_common/types/plugins/modules';
import {isValidURL} from '@lynx_common/utils';
import filesIpc from '@lynx_shared/ipc/files';
import {useTranslation} from '@lynx_shared/localization';
import {FolderOpenIcon} from '@solar-icons/react/bold-duotone';
import {isEmpty, isNil} from 'lodash-es';
import {memo, useCallback} from 'react';

import DescriptionGrid, {DescriptionGridItem} from '../../../../DescriptionGrid';

interface CardInfoDescriptionProps {
  folders: string[] | undefined;
  descriptions: CardInfoDescriptions;
}

const TITLE_TRANSLATION_KEYS: Record<string, string> = {
  'Installation Data': 'card.info.installationData',
  'Disk Usage': 'card.info.diskUsage',
};

const LABEL_TRANSLATION_KEYS: Record<string, string> = {
  'Installed On': 'card.info.installedOn',
  'Last Updated': 'card.info.lastUpdated',
  'Update Tag': 'card.info.updateTag',
  'Release Notes': 'card.info.releaseNotes',
  'Install Date': 'card.info.installDate',
  'Update Date': 'card.info.updateDate',
  'Current Version': 'card.info.currentVersion',
  'Latest Version': 'card.info.latestVersion',
  'Total Size': 'card.info.totalSize',
  'Extensions Size': 'card.info.extensionsSize',
};

function CardInfoDescription({folders, descriptions}: CardInfoDescriptionProps) {
  const {t, locale} = useTranslation();

  const translateTitle = useCallback(
    (title: string | undefined) => {
      if (!title) return title;
      const key = TITLE_TRANSLATION_KEYS[title];
      return key ? t(key, title) : title;
    },
    [t, locale],
  );

  const translateLabel = useCallback(
    (label: string | undefined) => {
      if (!label) return label;
      const key = LABEL_TRANSLATION_KEYS[label];
      return key ? t(key, label) : label;
    },
    [t, locale],
  );

  const getItems = useCallback(
    (items: CardInfoDescriptions_Items): DescriptionGridItem[] => {
      return items
        .map((item, index) => {
          if (isNil(item.result)) return null;

          const translatedLabel = translateLabel(item.label);

          if (item.result === 'loading') {
            return {key: index, label: translatedLabel, content: <Spinner className="flex" />};
          }

          if (isValidURL(item.result)) {
            return {
              key: index,
              label: translatedLabel,
              content: (
                <Link
                  onPress={() => {
                    if (item.result) window.open(item.result);
                  }}
                  className="no-underline hover:underline w-full">
                  <span className="text-wrap w-full overflow-hidden">{item.result}</span>
                  <Link.Icon />
                </Link>
              ),
            };
          }

          return {key: index, label: translatedLabel, content: item.result};
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
    },
    [translateLabel],
  );

  const openDir = useCallback((dir: string) => {
    filesIpc.openPath(dir);
  }, []);

  if (isEmpty(descriptions) && isEmpty(folders)) return null;

  return (
    <div className="flex flex-col gap-y-4">
      {descriptions?.map((desc, index) => {
        const items = getItems(desc.items);
        if (isEmpty(items)) return null;

        return (
          <DescriptionGrid
            columns={2}
            items={items}
            key={`desc_${index}`}
            itemClassName="bg-surface"
            className="bg-surface-secondary"
            title={translateTitle(desc.title)}
          />
        );
      })}

      {folders?.map((folder, index) => (
        <Button size="lg" variant="secondary" key={`openFolder_${index}`} onPress={() => openDir(folder)} fullWidth>
          <FolderOpenIcon />
          <span className="truncate text-sm font-medium">{folder}</span>
        </Button>
      ))}
    </div>
  );
}

export default memo(CardInfoDescription);
