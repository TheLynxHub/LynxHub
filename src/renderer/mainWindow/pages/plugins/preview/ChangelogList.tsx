import {Chip, ScrollShadow} from '@heroui/react';
import {usePluginsState} from '@lynx/redux/reducers/plugins';
import {ChangelogItem, ChangelogSubItem, PluginChangelog} from '@lynx_common/types/plugins';
import {useTranslation} from '@lynx_shared/localization';
import {motion} from 'framer-motion';
import {Bug, ChevronRight, CircleDot, Sparkles, Zap} from 'lucide-react';
import {memo} from 'react';

type CategoryTone = {
  icon: typeof Sparkles;
  labelClass: string;
  dotClass: string;
};

/**
 * Strips leading/inline pictographic emojis from backend category titles.
 */
function sanitizeCategoryName(category: string): string {
  return category.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '').trim();
}

/**
 * Maps cleaned category names to an icon and subtle semantic color tone.
 */
function getCategoryTone(cleanCategory: string): CategoryTone {
  const norm = cleanCategory.toLowerCase();
  if (norm.includes('new') || norm.includes('add')) {
    return {icon: Sparkles, labelClass: 'text-amber-500', dotClass: 'bg-amber-500/80'};
  }
  if (norm.includes('improve') || norm.includes('update') || norm.includes('change')) {
    return {icon: Zap, labelClass: 'text-accent', dotClass: 'bg-accent/80'};
  }
  if (norm.includes('fix') || norm.includes('bug')) {
    return {icon: Bug, labelClass: 'text-success', dotClass: 'bg-success/80'};
  }
  return {icon: CircleDot, labelClass: 'text-muted', dotClass: 'bg-muted/70'};
}

interface ChangelogEntryProps {
  item: ChangelogSubItem;
  depth?: number;
  dotClass: string;
}

/**
 * Renders an individual changelog bullet or nested group with RTL-safe indentation.
 */
function ChangelogEntry({item, depth = 0, dotClass}: ChangelogEntryProps) {
  if (typeof item === 'string') {
    return (
      <div className={`${depth > 0 ? 'ms-3' : ''} flex items-start gap-2.5 py-0.5`}>
        <span
          aria-hidden="true"
          className={`mt-2 shrink-0 rounded-full ${depth > 0 ? 'size-1 bg-muted/60' : `size-1.5 ${dotClass}`}`}
        />
        <span className="text-[13px] leading-relaxed text-foreground/85">{item}</span>
      </div>
    );
  }

  return (
    <div className={`${depth > 0 ? 'ms-3' : ''} mt-1 space-y-1`}>
      {Object.entries(item).map(([label, subItems]) => (
        <div key={label}>
          <div className="flex items-center gap-1.5 mb-1">
            <ChevronRight className="size-3.5 text-muted shrink-0 rtl:rotate-180" />
            <span className="text-[13px] font-semibold text-foreground">{label}</span>
          </div>
          <div className="space-y-0.5 border-s border-border/70 ms-1.5 ps-3">
            {subItems.map((subItem, index) => (
              <ChangelogEntry item={subItem} depth={depth + 1} dotClass={dotClass} key={`${label}_${index}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function CategoryGroup({category, entries}: {category: string; entries: ChangelogSubItem[]}) {
  const cleanName = sanitizeCategoryName(category);
  const {icon: Icon, labelClass, dotClass} = getCategoryTone(cleanName);

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <span
          className={
            'inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ' + labelClass
          }>
          <Icon className="size-3.5 shrink-0" />
          <span>{cleanName}</span>
        </span>
        <div className="h-px grow bg-border/50" />
      </div>
      <div className="space-y-1 ps-0.5">
        {entries.map((entry, index) => (
          <ChangelogEntry depth={0} item={entry} dotClass={dotClass} key={`${category}_${index}`} />
        ))}
      </div>
    </div>
  );
}

function ChangelogSection({item}: {item: ChangelogItem}) {
  return (
    <div className="space-y-4">
      {Object.entries(item).map(([category, entries]) => (
        <CategoryGroup key={category} entries={entries} category={category} />
      ))}
    </div>
  );
}

interface VersionHistoryCardProps {
  versionData: PluginChangelog;
  index: number;
  isInstalledVersion: boolean;
}

function VersionHistoryCard({versionData, index, isInstalledVersion}: VersionHistoryCardProps) {
  const {t} = useTranslation();
  const isLatest = index === 0;

  return (
    <motion.div
      className={`rounded-2xl border p-4 transition-colors duration-150 ${
        isLatest ? 'bg-surface/80 border-border' : 'bg-surface/40 border-border/60'
      }`}
      key={versionData.version}
      animate={{opacity: 1, y: 0}}
      initial={{opacity: 0, y: 8}}
      transition={{duration: 0.2, delay: Math.min(index * 0.03, 0.15)}}>
      <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-2.5 mb-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="font-JetBrainsMono text-base font-semibold tracking-tight text-foreground">
            {versionData.version}
          </h3>

          <div className="flex items-center gap-1.5">
            {isLatest && (
              <Chip
                size="sm"
                variant="soft"
                color="accent"
                className="font-semibold text-[10px] uppercase tracking-wider h-5 px-1.5 min-w-0">
                {t('plugins.latestRelease', 'Latest Release')}
              </Chip>
            )}

            {isInstalledVersion && (
              <Chip
                size="sm"
                variant="soft"
                color="success"
                className="font-semibold text-[10px] uppercase tracking-wider h-5 px-1.5 min-w-0">
                {t('plugins.installed', 'Installed')}
              </Chip>
            )}
          </div>
        </div>

        {versionData.date && <span className="font-JetBrainsMono text-xs text-muted shrink-0">{versionData.date}</span>}
      </div>

      <div className="space-y-4">
        {versionData.items.map((changelogItem, itemIndex) => (
          <ChangelogSection item={changelogItem} key={`${versionData.version}_v_${itemIndex}`} />
        ))}
      </div>
    </motion.div>
  );
}

const PluginChangelogList = memo(() => {
  const {t} = useTranslation();
  const selectedPlugin = usePluginsState('selectedPlugin');
  const installedList = usePluginsState('installedList');

  const selectedPluginId = selectedPlugin?.metadata.id;
  const installedVersion = installedList.find(item => item.id === selectedPluginId)?.version;
  const changes = selectedPlugin?.changes ?? [];

  return (
    <motion.div
      key="changelog"
      exit={{opacity: 0}}
      initial={{opacity: 0}}
      animate={{opacity: 1}}
      transition={{duration: 0.15}}
      className="size-full overflow-hidden">
      <ScrollShadow className="px-4 py-4 size-full">
        {changes.length === 0 ? (
          <div className="flex items-center justify-center h-full text-sm text-muted">
            {t('plugins.noChangelog', 'No changelog available.')}
          </div>
        ) : (
          <div className="max-w-4xl mx-auto space-y-3.5 pb-6">
            {changes.map((version, index) => (
              <VersionHistoryCard
                index={index}
                key={version.version}
                versionData={version}
                isInstalledVersion={version.version === installedVersion}
              />
            ))}
          </div>
        )}
      </ScrollShadow>
    </motion.div>
  );
});

PluginChangelogList.displayName = 'PluginChangelogList';

export default PluginChangelogList;
