import {Card, Chip} from '@heroui/react';
import {Terminal_Icon} from '@lynx_assets/icons';
import {useTranslation} from '@lynx_shared/localization';
import {CloudUploadIcon} from '@solar-icons/react/bold-duotone/cloud-upload';
import {EarthIcon} from '@solar-icons/react/bold-duotone/earth';
import {AnimatePresence, motion} from 'framer-motion';
import {memo} from 'react';

import {useFileDragDrop} from './useFileDragDrop';

const BACKDROP_CLASS =
  'fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm pointer-events-none p-6';

const CARD_CLASS =
  'border-2 border-dashed border-accent bg-surface/95 shadow-2xl p-8 flex flex-col items-center text-center gap-4';

/**
 * Visual drag-and-drop overlay for dropping supported files into LynxHub.
 * Routes files to Browser or Terminal based on file format.
 */
const DragDropOverlay = memo(() => {
  const {isDragging} = useFileDragDrop();
  const {t} = useTranslation();

  return (
    <AnimatePresence>
      {isDragging && (
        <motion.div
          role="status"
          aria-live="polite"
          exit={{opacity: 0}}
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          className={BACKDROP_CLASS}
          transition={{duration: 0.18, ease: 'easeOut'}}>
          <motion.div
            animate={{scale: 1, opacity: 1}}
            exit={{scale: 0.94, opacity: 0}}
            initial={{scale: 0.94, opacity: 0}}
            className="w-full max-w-lg pointer-events-none"
            transition={{type: 'spring', duration: 0.28, bounce: 0.15}}>
            <Card className={CARD_CLASS}>
              <div className="size-16 rounded-2xl bg-accent-soft flex items-center justify-center text-accent">
                <CloudUploadIcon className="size-8" />
              </div>

              <div className="flex flex-col gap-1">
                <Card.Title className="text-lg font-semibold text-foreground">
                  {t('dragDrop.title', 'Drop Files to Open or Execute')}
                </Card.Title>
                <Card.Description className="text-sm text-muted max-w-md">
                  {t('dragDrop.description', 'Open in Browser or run directly in Terminal')}
                </Card.Description>
              </div>

              {/* Destination Categories */}
              <div className="flex flex-col gap-3 w-full pt-1">
                {/* Browser row */}
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <Chip size="sm" variant="soft" color="accent" className="gap-1">
                    <EarthIcon className="size-3.5" />
                    <span>{t('dragDrop.typeDocuments', 'PDF & Web')}</span>
                  </Chip>
                  <Chip size="sm" variant="soft" color="default">
                    {t('dragDrop.typeImages', 'Images')}
                  </Chip>
                  <Chip size="sm" variant="soft" color="default">
                    {t('dragDrop.typeAudioVideo', 'Audio & Video')}
                  </Chip>
                  <Chip size="sm" variant="soft" color="default">
                    {t('dragDrop.typeCodeText', 'Code & Text')}
                  </Chip>
                </div>

                {/* Terminal row */}
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <Chip size="sm" variant="soft" color="accent" className="gap-1">
                    <Terminal_Icon className="size-3.5" />
                    <span>{t('dragDrop.typeScripts', 'Scripts (.sh, .bat, .ps1, .py)')}</span>
                  </Chip>
                  <Chip size="sm" variant="soft" color="default">
                    {t('dragDrop.typeExecutables', 'Executables & Shortcuts (.exe, .lnk)')}
                  </Chip>
                </div>
              </div>
            </Card>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});

export default DragDropOverlay;
