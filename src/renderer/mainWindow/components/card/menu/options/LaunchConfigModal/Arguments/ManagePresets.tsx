import {
  AlertDialog,
  Button,
  ButtonGroup,
  FieldError,
  Input,
  Key,
  Label,
  ListBox,
  Popover,
  Select,
  TextField,
} from '@heroui/react';
import {ChosenArgumentsData} from '@lynx_common/types';
import {useTranslation} from '@lynx_shared/localization';
import {motion} from 'framer-motion';
import {isEmpty} from 'lodash-es';
import {Dispatch, SetStateAction, useCallback, useMemo, useState} from 'react';

import {convertArrToObject} from '../../../../../../utils';
import TabAlertDialog from '../../../../../TabAlertDialog';

type Props = {
  presets: string[];
  setChosenArguments: Dispatch<SetStateAction<ChosenArgumentsData>>;
  chosenArguments: ChosenArgumentsData;
};

/**
 * PresetsManager component for managing and switching between multiple presets for arguments.
 * Allows creating new presets, duplicating existing ones, renaming presets, and deleting presets.
 */
export default function PresetsManager({chosenArguments, presets, setChosenArguments}: Props) {
  const {t, direction} = useTranslation();
  const [inputValue, setInputValue] = useState<string>('');
  const [createIsOpen, setCreateIsOpen] = useState<boolean>(false);
  const [renameValue, setRenameValue] = useState<string>('');
  const [renameIsOpen, setRenameIsOpen] = useState<boolean>(false);

  // Derive error message directly from input value and existing presets
  const inputErrorMessage = useMemo(() => {
    if (!createIsOpen) return '';
    const trimmed = inputValue.trim();
    if (isEmpty(trimmed)) return t('card.modals.presets.emptyError', 'Please enter preset name!');
    if (chosenArguments.data.some(data => data.preset.toLowerCase() === trimmed.toLowerCase())) {
      return t('card.modals.presets.existsError', 'The chosen name already exists!');
    }
    return '';
  }, [inputValue, chosenArguments.data, createIsOpen, t]);

  const isInputValid = isEmpty(inputErrorMessage) && !isEmpty(inputValue.trim());

  // Derive error message for rename input
  const renameErrorMessage = useMemo(() => {
    if (!renameIsOpen) return '';
    const trimmed = renameValue.trim();
    if (isEmpty(trimmed)) return t('card.modals.presets.emptyError', 'Please enter preset name!');
    if (
      trimmed.toLowerCase() !== chosenArguments.activePreset.toLowerCase() &&
      chosenArguments.data.some(data => data.preset.toLowerCase() === trimmed.toLowerCase())
    ) {
      return t('card.modals.presets.existsError', 'The chosen name already exists!');
    }
    return '';
  }, [renameValue, chosenArguments.data, chosenArguments.activePreset, renameIsOpen, t]);

  const isRenameValid =
    isEmpty(renameErrorMessage) && !isEmpty(renameValue.trim()) && renameValue.trim() !== chosenArguments.activePreset;

  const deletePreset = useCallback(
    (name: string) => {
      setChosenArguments(prevState => {
        const newData = prevState.data.filter(data => data.preset !== name);
        const remainingPresets = newData.map(data => data.preset);
        const nextActive = remainingPresets.includes('Default') ? 'Default' : remainingPresets[0] || '';

        return {
          activePreset: nextActive,
          data: newData,
        };
      });
    },
    [setChosenArguments],
  );

  const changeActivePreset = useCallback(
    (key: Key | null) => {
      if (!key || typeof key === 'number') return;
      setChosenArguments(prev => ({
        ...prev,
        activePreset: key,
      }));
    },
    [setChosenArguments],
  );

  const handleDuplicateExisting = useCallback(() => {
    const trimmed = inputValue.trim();
    if (!isInputValid || !trimmed) return;

    setChosenArguments(prevState => {
      const activeData = prevState.data.find(data => data.preset === prevState.activePreset);
      const duplicatedArgs = activeData ? [...activeData.arguments] : [];

      return {
        activePreset: trimmed,
        data: [...prevState.data, {preset: trimmed, arguments: duplicatedArgs}],
      };
    });
    setCreateIsOpen(false);
    setInputValue('');
  }, [inputValue, isInputValid, setChosenArguments]);

  const handleCreateNew = useCallback(() => {
    const trimmed = inputValue.trim();
    if (!isInputValid || !trimmed) return;

    setChosenArguments(prevState => ({
      activePreset: trimmed,
      data: [...prevState.data, {preset: trimmed, arguments: []}],
    }));
    setCreateIsOpen(false);
    setInputValue('');
  }, [inputValue, isInputValid, setChosenArguments]);

  const handleRename = useCallback(() => {
    const trimmed = renameValue.trim();
    if (!isRenameValid || !trimmed || !chosenArguments.activePreset) return;

    setChosenArguments(prevState => {
      const oldName = prevState.activePreset;
      const newData = prevState.data.map(data => (data.preset === oldName ? {...data, preset: trimmed} : data));
      return {
        activePreset: trimmed,
        data: newData,
      };
    });
    setRenameIsOpen(false);
    setRenameValue('');
  }, [isRenameValid, renameValue, chosenArguments.activePreset, setChosenArguments]);

  const sectionItems = useMemo(() => convertArrToObject(presets), [presets]);

  return (
    <motion.div animate={{opacity: 1}} initial={{opacity: 0}} className="flex flex-row space-x-2 items-end">
      {!isEmpty(sectionItems) && (
        <Select
          variant="secondary"
          selectionMode="single"
          allowsEmptyCollection={false}
          onChange={changeActivePreset}
          value={chosenArguments.activePreset}
          placeholder={t('card.modals.presets.placeholder', 'Preset')}
          aria-label={t('card.modals.presets.selectAria', 'Select Preset')}
          fullWidth>
          <Label>{t('card.modals.presets.label', 'Preset:')}</Label>
          <Select.Trigger>
            <Select.Value>{chosenArguments.activePreset}</Select.Value>
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox dir={direction}>
              {sectionItems.map(item => (
                <ListBox.Item id={item.name} key={item.name} textValue={item.name}>
                  <ListBox.ItemIndicator />
                  {item.name}
                  {item.name !== 'Default'}
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
      )}

      {chosenArguments.activePreset !== 'Default' && (
        <TabAlertDialog
          trigger={
            <Button variant="danger-soft" isDisabled={!chosenArguments.activePreset}>
              {t('card.modals.presets.delete', 'Delete')}
            </Button>
          }
          dialogClassName="sm:max-w-[400px]">
          <AlertDialog.CloseTrigger />
          <AlertDialog.Header>
            <AlertDialog.Icon status="danger" />
            <AlertDialog.Heading>{t('card.modals.presets.deleteTitle', 'Delete Preset')}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body>
            <p>
              {t(
                'card.modals.presets.deleteConfirm',
                'Are you sure you want to delete preset {{name}}? This action cannot be undone.',
                {name: chosenArguments.activePreset},
              )}
            </p>
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button slot="close" variant="tertiary">
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button slot="close" variant="danger" onPress={() => deletePreset(chosenArguments.activePreset)}>
              {t('card.modals.presets.delete', 'Delete')}
            </Button>
          </AlertDialog.Footer>
        </TabAlertDialog>
      )}

      {chosenArguments.activePreset !== 'Default' && (
        <Popover
          onOpenChange={isOpen => {
            setRenameIsOpen(isOpen);
            if (isOpen) {
              setRenameValue(chosenArguments.activePreset);
            } else {
              setRenameValue('');
            }
          }}
          isOpen={renameIsOpen}>
          <Button variant="secondary" isDisabled={!chosenArguments.activePreset}>
            {t('card.modals.presets.rename', 'Rename')}
          </Button>

          <Popover.Content>
            <Popover.Dialog className="gap-y-2 flex flex-col">
              <Popover.Arrow />
              <Popover.Heading>{t('card.modals.presets.renameTitle', 'Rename Preset')}</Popover.Heading>
              <TextField
                onKeyUp={e => {
                  if (e.key === 'Enter' && isRenameValid) handleRename();
                }}
                spellCheck="false"
                value={renameValue}
                variant="secondary"
                onChange={setRenameValue}
                isInvalid={!!renameErrorMessage && !isEmpty(renameValue.trim())}
                fullWidth
                autoFocus>
                <Input placeholder={t('card.modals.presets.inputPlaceholder', 'Preset name...')} />
                <FieldError>{renameErrorMessage}</FieldError>
              </TextField>

              <Button size="sm" onPress={handleRename} isDisabled={!isRenameValid} fullWidth>
                {t('card.modals.presets.rename', 'Rename')}
              </Button>
            </Popover.Dialog>
          </Popover.Content>
        </Popover>
      )}
      <Popover
        onOpenChange={isOpen => {
          setCreateIsOpen(isOpen);
          if (!isOpen) setInputValue('');
        }}
        isOpen={createIsOpen}>
        <Button variant="secondary">{t('card.modals.presets.new', 'New')}</Button>
        <Popover.Content>
          <Popover.Dialog className="gap-y-2 flex flex-col">
            <Popover.Arrow />
            <Popover.Heading>{t('card.modals.presets.newTitle', 'New Preset')}</Popover.Heading>
            <TextField
              onKeyUp={e => {
                if (e.key === 'Enter' && isInputValid) handleCreateNew();
              }}
              value={inputValue}
              spellCheck="false"
              variant="secondary"
              onChange={setInputValue}
              isInvalid={!!inputErrorMessage && !isEmpty(inputValue.trim())}
              fullWidth
              autoFocus>
              <Input placeholder={t('card.modals.presets.inputPlaceholder', 'Preset name...')} />
              <FieldError>{inputErrorMessage}</FieldError>
            </TextField>

            <ButtonGroup className="w-full" isDisabled={!isInputValid}>
              <Button size="sm" className="flex-1" onPress={handleCreateNew}>
                {t('card.modals.presets.create', 'Create')}
              </Button>
              <Button size="sm" className="flex-1" onPress={handleDuplicateExisting}>
                {t('card.modals.presets.duplicate', 'Duplicate')}
              </Button>
            </ButtonGroup>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
    </motion.div>
  );
}
